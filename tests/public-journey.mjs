import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const url = process.env.APP_URL;
if (!url?.startsWith("https://"))
  throw Error("Set APP_URL to the public HTTPS origin.");
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "chromium",
  headless: true,
  args: ["--no-sandbox"],
});
const mobile = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 1,
  isMobile: true,
  hasTouch: true,
};
const owner = await browser.newContext(mobile);
const second = await browser.newContext(mobile);
const page = await owner.newPage();
const fail = [];
page.on("pageerror", (e) => fail.push(e.message));
const response = async (context) => {
  const tab = context.pages()[0] ?? (await context.newPage());
  if (tab.url() === "about:blank") await tab.goto(url);
  return tab.evaluate(async () => {
    const res = await fetch("/api/journal");
    if (!res.ok) throw Error("Journal read failed");
    return res.json();
  });
};
const fits = async () =>
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    "Page overflows the mobile viewport",
  );
try {
  await page.goto(url, { waitUntil: "networkidle" });
  assert.match(await page.title(), /Second Pour/);
  assert.ok(
    await page.locator('meta[name="description"]').getAttribute("content"),
  );
  assert.equal(
    await page.evaluate(async () => (await fetch("/icon.svg")).status),
    200,
  );
  await fits();
  if (process.env.QA_PICTURES)
    await page.screenshot({
      path: "/tmp/second-pour-mobile.png",
      fullPage: true,
    });
  assert.equal(
    await page
      .getByRole("button", { name: "Sake", exact: true })
      .getAttribute("aria-pressed"),
    "true",
  );
  const began = Date.now();
  await page
    .getByRole("button", { name: "Start tasting", exact: true })
    .click();
  await page.getByRole("button", { name: "Fruity", exact: true }).click();
  await page.getByRole("button", { name: "Chilled", exact: true }).click();
  await page.locator("#note").fill("A little pear on the finish.");
  assert.equal(
    await page.getByText("Expected style", { exact: true }).count(),
    0,
  );
  await page.getByRole("button", { name: "Reveal the guide" }).click();
  await fits();
  assert.ok(
    await page
      .getByText("A little pear on the finish.", { exact: true })
      .isVisible(),
  );
  assert.ok(
    await page.getByText("Expected style", { exact: true }).isVisible(),
  );
  if (process.env.QA_PICTURES)
    await page.screenshot({
      path: "/tmp/second-pour-reveal.png",
      fullPage: true,
    });
  await page.getByRole("button", { name: "4 stars", exact: true }).click();
  await page.getByRole("button", { name: "Yes", exact: true }).click();
  await page.route(
    "**/api/journal",
    (route) =>
      route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ error: "Connection interrupted." }),
      }),
    { times: 1 },
  );
  await page.getByRole("button", { name: "Save to my journal" }).click();
  await page
    .getByRole("status")
    .filter({ hasText: "Your notes are kept in this browser." })
    .waitFor();
  await page.reload();
  assert.ok(
    await page
      .getByText("A little pear on the finish.", { exact: true })
      .isVisible(),
  );
  const saving = page.waitForResponse(
    (r) => r.url().endsWith("/api/journal") && r.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Save to my journal" }).click();
  const saved = await saving;
  if (!saved.ok())
    throw Error(
      "Public journal save " + saved.status() + " " + (await saved.text()),
    );
  await page.getByText("Saved to your journal", { exact: true }).waitFor();
  const seconds = (Date.now() - began) / 1000;
  assert.ok(await page.getByRole("heading", { name: "Dassai 45" }).isVisible());
  const rows = await response(owner);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].entry.note, "A little pear on the finish.");
  assert.equal(rows[0].entry.temperature, "Chilled");
  assert.deepEqual(await response(second), []);
  await page.reload();
  await page.locator("nav").getByRole("link", { name: "My journal" }).click();
  await page.getByRole("button", { name: /Hakkaisan/ }).click();
  await page.getByRole("button", { name: "Edit verdict" }).click();
  await page.getByRole("button", { name: "2 stars", exact: true }).click();
  await page.getByRole("button", { name: "No", exact: true }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.getByText("Saved to your journal", { exact: true }).waitFor();
  const updated = await response(owner);
  assert.equal(updated.length, 1);
  assert.equal(updated[0].id, rows[0].id);
  assert.equal(updated[0].entry.order, "No");
  assert.equal(updated[0].entry.stars, 2);
  assert.ok(await page.getByText(/Since you would pass/).isVisible());
  const other = await second.newPage();
  await other.goto(url);
  await other.getByRole("button", { name: "Wine", exact: true }).click();
  await other
    .getByRole("button", { name: "Use my own bottle", exact: false })
    .click();
  await other.locator("#bottle-name").fill("Mobile QA wine");
  await other.locator("#style").selectOption("Crisp white");
  await other.getByRole("button", { name: "Start tasting" }).click();
  await other.getByRole("button", { name: "Bright acidity" }).click();
  await other.getByRole("button", { name: "Reveal the guide" }).click();
  await other.getByRole("button", { name: "3 stars" }).click();
  await other.getByRole("button", { name: "Maybe" }).click();
  await other.getByRole("button", { name: "Save to my journal" }).click();
  await other.getByText("Saved to your journal", { exact: true }).waitFor();
  const otherRows = await response(second);
  assert.equal(otherRows.length, 1);
  assert.equal(otherRows[0].entry.bottle, "Mobile QA wine");
  assert.equal((await response(owner)).length, 1);
  assert.deepEqual(fail, []);
  console.log(
    "PASS: fresh 390px homepage, metadata, example, blind tasting, guide, save (" +
      seconds.toFixed(1) +
      "s automated), reload, reopen, edit without duplication, different recommendation, manual wine, isolated journals.",
  );
} finally {
  await browser.close();
}
