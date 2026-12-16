// Capture only reviewed demo data in a fresh, signed-out browser context.
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("../tools/runner-smoke/node_modules/playwright");

async function capture() {
  const port = process.argv[2] || "3217";
  assert.match(port, /^\d{1,5}$/);
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 1030 } });
    const shot = name => page.screenshot({
      path: path.resolve(__dirname, "../docs/images", name + ".png"),
      animations: "disabled",
    });
    await page.goto(`http://127.0.0.1:${port}/explore`);
    await page.getByText("Hashes match").waitFor();
    assert.equal(await page.locator(".alert").count(), 0);
    assert.equal(await page.locator(".seal").innerText(), "Verified");
    assert.equal(await page.locator(".pair").count(), 6);
    await shot("checkout");

    await page.getByRole("button", { name: "Compare receipts" }).click();
    await page.locator(".pair summary").first().click();
    assert.equal(await page.locator(".pair").count(), 3);
    await page.locator(".report-nav").evaluate(el => el.scrollIntoView());
    await shot("comparison");

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Browser matrix" }).click();
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot("mobile");
  } finally {
    await browser.close();
  }
}

capture().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
