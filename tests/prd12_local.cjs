// Exercise the pinned production launcher with an isolated browser session.
const assert = require("node:assert/strict");
const { spawn, spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { once } = require("node:events");
const { setTimeout: delay } = require("node:timers/promises");

const root = path.resolve(__dirname, "..");
const release = path.join(root, ".reprostamp", "local-release-hosted-demo-rc.1");
const port = process.argv[3] ?? "3100";
const origin = `http://127.0.0.1:${port}`;
const launcher = path.join(root, "scripts", "local_release.py");

async function stop(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited = once(child, "exit");
  child.kill("SIGTERM");
  const [code] = await exited;
  assert.equal(code, 0, "Local release did not stop cleanly.");
}

function start(evidence, log) {
  const output = fs.openSync(path.join(evidence, log), "wx");
  try {
    return spawn("python3", [launcher, "serve", "--port", port], { cwd: root, stdio: ["ignore", output, output] });
  } finally {
    fs.closeSync(output);
  }
}

async function ready(child) {
  const end = Date.now() + 45_000;
  while (Date.now() < end) {
    if (child.exitCode !== null || child.signalCode !== null) throw new Error("Launcher exited before readiness.");
    try {
      const response = await fetch(origin + "/api/v1/openapi.json", { signal: AbortSignal.timeout(1000) });
      if (response.ok) return;
    } catch {}
    await delay(250);
  }
  throw new Error("Production launcher did not become ready.");
}

async function eventFrom(page, endpoint, cursor) {
  return page.evaluate(async ({ endpoint, cursor }) => {
    const response = await fetch(endpoint, {
      headers: cursor ? { "Last-Event-ID": String(cursor) } : {},
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok || !response.headers.get("content-type")?.startsWith("text/event-stream")) {
      throw new Error(`Expected SSE, received HTTP ${response.status}`);
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    try {
      let pending = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) throw new Error("Event stream ended before the expected event.");
        pending += decoder.decode(value, { stream: true });
        let separator;
        while ((separator = pending.indexOf("\n\n")) !== -1) {
          const frame = pending.slice(0, separator);
          pending = pending.slice(separator + 2);
          const id = Number(frame.match(/^id: (\d+)$/m)?.[1]);
          if (id >= (cursor ? cursor + 1 : 3)) return id;
        }
      }
    } finally {
      await reader.cancel();
    }
  }, { endpoint, cursor });
}

async function main() {
  assert.ok(process.argv[2], "Usage: node tests/prd12_local.cjs NEW_EVIDENCE_DIRECTORY [DASHBOARD_PORT]");
  const evidence = path.resolve(process.argv[2]);
  fs.mkdirSync(evidence, { mode: 0o700 });
  const { chromium } = require(path.join(release, "tools/runner-smoke/node_modules/playwright"));
  const browser = await chromium.launch();
  let child;
  try {
    child = start(evidence, "serve.log");
    await ready(child);
    const owner = await browser.newContext({ acceptDownloads: true });
    const anonymous = await browser.newContext();
    const page = await owner.newPage();
    await page.goto(origin);
    const password = fs.readFileSync(path.join(release, ".reprostamp/prd03/owner-password"), "utf8").trim();
    await page.getByLabel("Owner password").fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.getByRole("button", { name: "New run", exact: true }).first().click();
    const cookies = await owner.cookies(origin + "/api/v1/session");
    const session = cookies.find(({ name }) => name === "reprostamp_owner");
    assert.ok(session?.httpOnly && session.sameSite === "Strict");
    await page.getByLabel("Repository").selectOption("checkout");
    await page.getByLabel("Profile").selectOption("checkout");
    await page.getByRole("button", { name: "Start run", exact: true }).click();
    await page.getByText("Attempt started", { exact: true }).first().waitFor();

    const run = new URL(page.url()).searchParams.get("run");
    assert.match(run, /^[0-9a-f-]{36}$/);
    const endpoint = `/api/v1/runs/${run}`;
    const cursor = await eventFrom(page, endpoint + "/events", 0);
    const resumedAt = await eventFrom(page, endpoint + "/events", cursor);
    assert.equal(resumedAt, cursor + 1);
    console.log(`PASS production event stream resumed from ${cursor} at ${resumedAt}`);

    const receipt = page.getByRole("link", { name: "Download receipt", exact: true });
    await receipt.waitFor({ timeout: 240_000 });
    await page.getByText("Complete", { exact: true }).waitFor();
    const matrix = page.getByRole("table", { name: "Browser verification matrix" });
    assert.equal(await matrix.getByText("Assertion failed", { exact: true }).count(), 6);
    assert.equal(await matrix.getByText("Passed", { exact: true }).count(), 18);
    const sequences = () => page.locator("[data-sequence]").evaluateAll(
      (items) => items.map((element) => Number(element.dataset.sequence)),
    );
    const timeline = await sequences();
    assert.ok(timeline.length >= resumedAt);
    assert.deepEqual(timeline, timeline.map((_, index) => index + 1));
    const [download] = await Promise.all([page.waitForEvent("download"), receipt.click()]);
    const receiptPath = path.join(evidence, "receipt.zip");
    await download.saveAs(receiptPath);
    const detail = await owner.request.get(origin + endpoint);
    assert.equal(detail.status(), 200);
    const row = await detail.json();
    assert.equal(row.state, "completed");
    assert.equal(row.verdict, "VERIFIED");
    assert.equal(row.attempts.length, 12);
    const trace = await matrix.getByRole("link", { name: "Trace", exact: true }).first().getAttribute("href");
    for (const denied of ["/api/v1/registry", "/api/v1/runs", endpoint, endpoint + "/events",
      endpoint + "/receipt", trace]) {
      const response = await anonymous.request.get(new URL(denied, origin).href);
      assert.equal(response.status(), 401, denied);
    }
    const submission = await anonymous.request.post(origin + "/api/v1/runs", {
      headers: { Origin: origin, "Idempotency-Key": "49384d7f-cc54-4bf5-b739-4c65176f25a4" },
      data: { repo_id: "checkout", profile_id: "checkout", base_ref: "checkout-base", head_ref: "checkout-fixed" },
    });
    assert.equal(submission.status(), 401);
    console.log("PASS checkout completed 12 attempts and anonymous operations and evidence were denied");

    await stop(child);
    child = start(evidence, "restart.log");
    await ready(child);
    await page.reload();
    await receipt.waitFor();
    await page.locator(`[data-sequence="${timeline.at(-1)}"]`).waitFor();
    assert.deepEqual(await sequences(), timeline);
    const restored = await owner.request.get(origin + endpoint + "/receipt");
    assert.ok(restored.ok());
    assert.deepEqual(await restored.body(), fs.readFileSync(receiptPath));
    console.log(`PASS planned restart retained all ${timeline.length} events and the same receipt`);
    const verified = spawnSync(path.join(release, ".venv/bin/reprostamp"), ["verify", receiptPath], {
      cwd: root, env: { ...process.env, PATH: "/usr/bin:/bin" }, encoding: "utf8",
    });
    assert.equal(verified.status, 0, verified.stderr);
    assert.match(verified.stdout, /Recorded verdict: VERIFIED/);
    console.log(verified.stdout.trim());
    fs.writeFileSync(path.join(evidence, "result.json"), JSON.stringify({
      run, cursor, resumedAt, timeline, attempts: row.attempts.length, executionState: row.state, verdict: row.verdict,
    }, null, 2) + "\n");
  } finally {
    await browser.close();
    if (child) await stop(child);
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
