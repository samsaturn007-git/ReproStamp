// Run against the local dashboard. No API, worker or credentials needed.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium } = require("../tools/runner-smoke/node_modules/playwright");
const { unzipSync, zipSync } = require("../dashboard/node_modules/fflate");
const pages = process.argv[2] === "--pages";
const url = pages ? process.argv[3] : (process.argv[2] || "http://127.0.0.1:3217") + "/explore";
const sample = fs.readFileSync("docs/demo/checkout-receipt.zip");

async function main() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ permissions: ["clipboard-read", "clipboard-write"] });
    page.setDefaultTimeout(pages ? 30000 : 6000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const button = (name) => page.getByRole("button", { name, exact: true });
    const picker = page.getByLabel("Active receipt");
    const apiCalls = [];
    page.on("request", (r) => {
      if (new URL(r.url()).pathname.includes("/api/")) apiCalls.push(r.url());
    });
    const target = new URL(url);
    if (pages) target.searchParams.set("run", "00000000-0000-0000-0000-000000000000");
    assert.equal((await page.goto(target.href)).status(), 200);
    if (pages) {
      await page.getByRole("link", { name: "View on GitHub" }).waitFor();
      assert.equal(await page.getByText("Run dashboard").count(), 0);
      await page.locator(".brand img").evaluate((img) => img.decode());
    }
    await page.getByText("Hashes match").waitFor();
    assert.equal(await page.locator(".pair").count(), 6);
    assert.equal(await page.locator(".result.passed").count(), 18);
    assert.equal(await page.locator(".result.assertion_failed").count(), 6);
    assert.match(await page.locator(".hero").innerText(), /\$110\.00 to the expected \$90\.00/);
    const filter = page.getByRole("searchbox", { name: "Filter by case or browser" });
    await filter.fill("  FireFox ");
    assert.equal(await page.locator(".pair").count(), 2);
    await button("Changes").click();
    assert.equal(await page.locator(".pair").count(), 1);
    await button("Needs review").click();
    await page.getByText("No matching checks.").waitFor();
    await button("Show all checks").click();
    assert.equal(await filter.inputValue(), "");
    assert.equal(await page.locator(".pair").count(), 6);
    await page.locator(".pair summary").first().press("Enter");
    assert.match(await page.locator(".pair[open]").innerText(), /\$90\.00.*\$110\.00/);
    await button("View screenshot").first().click();
    await page
      .getByRole("dialog")
      .locator("img")
      .evaluate((img) => img.decode());
    await page.keyboard.press("Escape");
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      button("Download trace").first().click(),
    ]);
    assert.deepEqual(
      fs.readFileSync(await download.path()),
      Buffer.from(unzipSync(sample)["chromium/base/attempt-1/checkout.discount/trace.zip"]),
    );
    await button("Compare receipts").click();
    assert.equal(await page.locator(".pair").count(), 3);
    assert.equal(await page.locator(".alert").count(), 0);
    await button("Copy summary").click();
    const text = await page.evaluate(() => navigator.clipboard.readText());
    assert.match(text, /6 changed outcomes/);
    assert.match(text, /e054dde86ec8aea0/);
    await page.getByLabel("Compare candidate from").selectOption("2");
    await page.getByText(/Comparison conditions.*runner platform/).waitFor();
    await page.getByText(/No changed functional/).waitFor();
    await button("Environment").click();
    await page.getByText("159.0.8154.6").waitFor();
    await picker.selectOption("1");
    await page.locator(".seal").getByText("Failed").waitFor();
    await page.getByText("Hashes match").waitFor();
    await button("Needs review").click();
    assert.equal(await page.locator(".pair").count(), 3);
    await filter.fill("full-price");
    assert.equal(await page.locator(".pair").count(), 0);
    const requests = [];
    page.on("request", (r) => requests.push(r.url()));
    const input = page.locator("input[type=file]");
    await input.setInputFiles("docs/demo/checkout-receipt.zip");
    await page.locator(".seal").getByText("Verified").waitFor();
    for (const name of ["receipt.md", "receipt.json"]) {
      const files = unzipSync(sample);
      if (name === "receipt.json") {
        const json = JSON.parse(new TextDecoder().decode(files[name]));
        json.payload.detail = "changed";
        files[name] = Buffer.from(JSON.stringify(json));
      } else files[name][0] ^= 1;
      await input.setInputFiles({
        name: "edited.zip",
        mimeType: "application/zip",
        buffer: Buffer.from(zipSync(files)),
      });
      await page.getByRole("alert").waitFor();
      assert.equal(await picker.inputValue(), "0");
    }
    assert.deepEqual(requests, []);
    await page.reload();
    await page.getByText("Hashes match").waitFor();
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      for (const name of ["Browser matrix", "Compare receipts", "Environment"]) {
        await button(name).click();
        assert.equal(await page.evaluate(() => document.body.scrollWidth), width, name);
      }
    }
    // A different, internally consistent payload cannot inherit the sample narrative.
    await page.route("**/explore/checkout-receipt.zip", (route) =>
      route.fulfill({ path: "docs/demo/checkout-ineffective.zip", contentType: "application/zip" }),
    );
    await page.reload();
    await page.getByText(/Some receipts could not be opened/).waitFor();
    assert.equal(await picker.locator("option").count(), 2);
    await page.locator(".seal").getByText("Failed").waitFor();
    // Local files can be used even when all sample requests fail.
    await page.route("**/explore/*.zip", (route) => route.fulfill({ status: 404 }));
    await page.reload();
    await page.getByText(/Some receipts could not be opened/).waitFor();
    await input.setInputFiles("docs/demo/checkout-ineffective.zip");
    await page.locator(".seal").getByText("Failed").waitFor();
    await button("Compare receipts").click();
    await page.getByText(/Open another ZIP/).waitFor();
    await input.setInputFiles("docs/demo/checkout-receipt.zip");
    await page.locator(".seal").getByText("Verified").waitFor();
    await button("Compare receipts").click();
    assert.equal(await page.locator(".pair").count(), 3);
    assert.equal(await page.evaluate(() => document.body.scrollWidth), 320);
    await button("Close local ZIP").click();
    await page.locator(".seal").getByText("Failed").waitFor();
    await button("Close local ZIP").click();
    assert.equal(await page.locator(".hero").count(), 0);
    assert.deepEqual(errors, []);
    assert.deepEqual(apiCalls, []);
    console.log(
      "PASS matrix, screenshot, trace, comparison, drift, summary, private import, tamper checks and responsive views",
    );
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
