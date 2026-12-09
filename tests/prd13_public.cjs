// Check the GitHub-rendered public walkthrough in fresh desktop and mobile browser contexts.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { chromium, devices } = require("../tools/runner-smoke/node_modules/playwright");

const [url, evidence] = process.argv.slice(2);
const demo = path.resolve(__dirname, "../docs/demo");
const title = "Checkout verification walkthrough";
const receiptName = "Download the verified receipt ZIP";

async function walkthrough(browser, options) {
  const context = await browser.newContext({ ...options, acceptDownloads: true });
  const page = await context.newPage();
  assert.equal((await page.goto(url, { waitUntil: "domcontentloaded" })).status(), 200);
  const article = page.locator("article.markdown-body").filter({
    has: page.getByRole("heading", { name: title, exact: true }),
  });
  await article.waitFor();
  const cookies = await context.cookies(url);
  assert.ok(cookies.every(({ name, value }) =>
    !/^user_session$|^__Host-user_session_same_site$/i.test(name) && (name !== "logged_in" || value === "no")));
  assert.equal(await article.getByRole("cell", { name: /^(Base|Fix) [12]$/ }).count(), 12);
  assert.equal(await article.locator("form, input").count(), 0);
  assert.equal(await article.getByRole("button", { name: /^(new run|start run|sign in)$/i }).count(), 0);
  const screenshot = article.getByRole("img", { name: /Chromium baseline checkout/ });
  await screenshot.scrollIntoViewIfNeeded();
  await screenshot.evaluate((element) => element.decode());
  const report = await article.evaluate((element) => ({
    width: window.innerWidth,
    tables: [...element.querySelectorAll("table")].map((table) => ({
      scrolls: table.scrollWidth > table.clientWidth,
      maxCellRight: Math.max(...[...table.querySelectorAll("td")].map((cell) => cell.getBoundingClientRect().right)),
    })),
  }));
  assert.equal(report.tables.length, 3);
  assert.ok(report.tables.every(({ scrolls, maxCellRight }) => !scrolls && maxCellRight <= report.width),
    JSON.stringify(report));
  return { context, page, article };
}

async function main() {
  assert.ok(url && evidence, "Usage: node tests/prd13_public.cjs PUBLIC_WALKTHROUGH_URL NEW_EVIDENCE_DIR");
  await fs.mkdir(evidence, { mode: 0o700 });
  const browser = await chromium.launch();
  try {
    const desktop = await walkthrough(browser, { viewport: { width: 1366, height: 900 } });
    const downloadLink = desktop.article.getByRole("link", { name: receiptName, exact: true });
    await downloadLink.focus();
    await desktop.page.keyboard.press("Shift+Tab");
    await desktop.page.keyboard.press("Tab");
    assert.equal(await downloadLink.evaluate((link) => document.activeElement === link), true);
    const [download] = await Promise.all([desktop.page.waitForEvent("download"), desktop.page.keyboard.press("Enter")]);
    const saved = path.join(evidence, "checkout-receipt.zip");
    await download.saveAs(saved);
    assert.deepEqual(await fs.readFile(saved), await fs.readFile(path.join(demo, "checkout-receipt.zip")));
    await desktop.page.screenshot({ path: path.join(evidence, "desktop.png"), fullPage: true });
    await desktop.context.close();
    const { defaultBrowserType, ...mobileProfile } = devices["iPhone SE"];
    const mobile = await walkthrough(browser, mobileProfile);
    await mobile.article.getByRole("link", { name: receiptName, exact: true }).scrollIntoViewIfNeeded();
    await mobile.page.screenshot({ path: path.join(evidence, "mobile.png"), fullPage: true });
    await mobile.context.close();
    console.log("PASS signed-out desktop and mobile render all 12 attempts and the baseline screenshot.");
    console.log("PASS keyboard activation downloads the exact verified receipt ZIP.");
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
