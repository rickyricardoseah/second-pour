import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const url = process.env.APP_URL;
if (!url?.startsWith("https://"))
  throw Error("Set APP_URL to the deployed HTTPS origin.");
const drink = process.env.LABEL_KIND || "Wine";
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROMIUM_PATH || "chromium",
  args: ["--no-sandbox"],
});
try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  await page.goto(url);
  await page.getByRole("button", { name: drink, exact: true }).click();
  await page.locator("[data-source=own]").click();
  let file = process.env.LABEL_FILE;
  if (!file) {
    const png = await page.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 1240;
      c.height = 860;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.fillStyle = "#202018";
      ctx.textAlign = "center";
      ctx.font = "72px Georgia";
      ctx.fillText("CEDAR BRIDGE", 620, 230);
      ctx.font = "54px sans-serif";
      ctx.fillText("PINOT NOIR", 620, 380);
      ctx.fillText("MARLBOROUGH", 620, 485);
      ctx.font = "42px sans-serif";
      ctx.fillText("2022     13.5%     750 ml", 620, 660);
      return c.toDataURL().split(",")[1];
    });
    file = {
      name: "test-label.png",
      mimeType: "image/png",
      buffer: Buffer.from(png, "base64"),
    };
  }
  await page.locator("[data-photo=upload]").setInputFiles(file);
  assert.equal(await page.locator("[data-scan=read]").isVisible(), false);
  await page.locator(".scan-result:visible").waitFor({ timeout: 110000 });
  const identified = await page.locator(".scan-result h4").innerText();
  assert.notEqual(identified, "Bottle name uncertain");
  const expected =
    process.env.EXPECTED_BOTTLE ||
    (process.env.LABEL_FILE ? "" : "CEDAR BRIDGE");
  assert.ok(
    identified.toLowerCase().includes(expected.toLowerCase()),
    "Unexpected label identity: " + identified,
  );
  await page
    .getByRole("button", { name: "Use these details", exact: true })
    .click();
  assert.equal(await page.locator("#bottle-name").inputValue(), identified);
  await page.getByRole("button", { name: "Start tasting" }).click();
  await page.locator("#note").fill("Soft on the finish");
  await page.getByRole("button", { name: "Reveal the guide" }).click();
  await page.getByRole("button", { name: "4 stars", exact: true }).click();
  await page.getByRole("button", { name: "Yes", exact: true }).click();
  await page.getByRole("button", { name: "Save to my journal" }).click();
  await page.getByText("Saved to your journal", { exact: true }).waitFor();
  await page.reload();
  await page.locator("nav").getByRole("link", { name: "My journal" }).click();
  const row = page.locator("[data-open]").filter({ hasText: identified });
  await row.waitFor();
  assert.equal(await row.count(), 1);
  await row.click();
  await page.getByText("Soft on the finish", { exact: true }).waitFor();
  console.log(
    "Passed mobile scan, confirm, tasting, save and reopen:",
    identified,
  );
} finally {
  await browser.close();
}
