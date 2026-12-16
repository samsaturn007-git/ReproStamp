// Follow the anonymous GitHub evidence chain from the walkthrough to the exact fixture commits.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require("../tools/runner-smoke/node_modules/playwright");

const [walkthrough, evidence] = process.argv.slice(2);
const demo = path.resolve(__dirname, "../docs/demo");
const api = "https://api.github.com/repos/samsaturn007-git/ReproStamp";
const base = "d3e8d0413daf4064085e7713206c3fa937d95b15";
const cases = [
  { pr: 1, sha: "e054dde86ec8aea0f56d1f830d2863a43639981f", state: "failure", section: "ineffective-candidate" },
  { pr: 2, sha: "51a49a82f83c56b84547a01ba80d883abb5f0943", state: "success", section: "known-fix" },
];

async function get(request, url) {
  const response = await request.get(url, { timeout: 30_000 });
  assert.equal(response.status(), 200, url);
  return response;
}

async function main() {
  assert.ok(walkthrough && evidence, "Usage: node tests/prd14_public.cjs WALKTHROUGH_URL NEW_EVIDENCE_DIRECTORY");
  await fs.mkdir(evidence, { mode: 0o700 });
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    assert.equal((await page.goto(walkthrough, { waitUntil: "domcontentloaded" })).status(), 200);
    const link = page.getByRole("link", { name: "Follow the GitHub pull requests and receipt-backed statuses" });
    // The walkthrough may be on main. Published statuses must stay on the reviewed commit.
    const publication = "3b0f09db6eadda7f0d87529c3869508743f906d7";
    const evidencePage = `https://github.com/samsaturn007-git/ReproStamp/blob/${publication}/docs/demo/github-evidence.md`;
    const source = await get(context.request,
      `https://raw.githubusercontent.com/samsaturn007-git/ReproStamp/${publication}/docs/demo/github-evidence.md`);
    assert.deepEqual(await source.body(), await fs.readFile(path.join(demo, "github-evidence.md")));
    await link.click();
    const article = page.locator("article.markdown-body").filter({
      has: page.getByRole("heading", { name: "GitHub checkout evidence", exact: true }),
    });
    await article.waitFor();
    const cookies = await context.cookies("https://github.com");
    assert.ok(cookies.every(({ name, value }) =>
      !/^user_session$|^__Host-user_session_same_site$/i.test(name) && (name !== "logged_in" || value === "no")));

    const links = await article.getByRole("link").evaluateAll((items) =>
      items.filter((item) => !item.getAttribute("href").startsWith("#")).map((item) => item.href),
    );
    assert.equal(links.length, 8, links);
    const saved = new Set();
    for (const url of links) {
      const response = await get(context.request, url);
      if (new URL(url).hostname !== "raw.githubusercontent.com") continue;
      const filename = path.basename(new URL(url).pathname);
      assert.ok(["checkout-receipt.zip", "checkout-ineffective.zip", "checkout-amd64.zip"].includes(filename));
      const bytes = await response.body();
      assert.deepEqual(bytes, await fs.readFile(path.join(demo, filename)));
      await fs.writeFile(path.join(evidence, filename), bytes);
      saved.add(filename);
    }
    assert.equal(saved.size, 3);

    const observed = [];
    for (const expected of cases) {
      const pr = await (await get(context.request, `${api}/pulls/${expected.pr}`)).json();
      assert.equal(pr.base.sha, base);
      assert.equal(pr.head.sha, expected.sha);
      assert.ok(links.includes(pr.html_url));
      assert.ok(links.includes(`https://github.com/samsaturn007-git/ReproStamp/commit/${pr.head.sha}`));
      const status = await (await get(context.request, `${api}/commits/${expected.sha}/status`)).json();
      assert.equal(status.sha, expected.sha);
      const check = status.statuses.find(({ context }) => context === "ReproStamp / checkout receipt");
      assert.ok(check);
      assert.equal(check.state, expected.state);
      assert.equal(check.target_url, `${evidencePage}#${expected.section}`);
      await get(context.request, check.target_url);
      observed.push({ pullRequest: pr.html_url, sha: pr.head.sha, state: check.state, evidence: check.target_url });
      console.log(`PASS public PR #${expected.pr} ${expected.sha} ${check.state} links to the reviewed receipt evidence.`);
    }
    await page.screenshot({ path: path.join(evidence, "github-evidence.png"), fullPage: true });
    await fs.writeFile(path.join(evidence, "links.json"), JSON.stringify(observed, null, 2) + "\n");
    console.log("PASS every evidence page link opened signed out and all three public ZIPs matched the reviewed files.");
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
