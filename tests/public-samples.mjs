import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const url = process.env.APP_URL;
if (!url?.startsWith("https://"))
  throw Error("Set APP_URL to the public HTTPS origin.");
const b = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "chromium",
  headless: true,
  args: ["--no-sandbox"],
});
try {
  for (const [kind, name, sense, next] of [
    ["Sake", "Hakkaisan Tokubetsu Honjozo", "Fruity", "Dassai 45"],
    ["Wine", "Cloudy Bay Sauvignon Blanc", "Citrus", "Dr. L Riesling"],
  ]) {
    const ctx = await b.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    const p = await ctx.newPage();
    await p.goto(url);
    await p.getByRole("button", { name: kind, exact: true }).click();
    const upload = p.waitForResponse(
      (r) =>
        r.url().endsWith("/api/label/prepare") &&
        r.request().method() === "POST",
    );
    await p
      .getByRole("button", {
        name: "Scan sample " + kind.toLowerCase() + " label",
      })
      .click();
    assert.equal((await upload).status(), 200);
    await p.waitForFunction(
      () => !!document.querySelector("#bottle-name")?.value,
      undefined,
      { timeout: 115000 },
    );
    assert.equal(await p.locator("#bottle-name").inputValue(), name);
    assert.ok(await p.locator("#label").inputValue());
    assert.ok(await p.locator("#style").inputValue());
    await p.getByRole("button", { name: "Start tasting" }).click();
    await p.getByRole("button", { name: sense, exact: true }).click();
    await p.getByRole("button", { name: "Reveal the guide" }).click();
    assert.ok(!(await p.getByText(/No style reference/).count()));
    await p.getByRole("button", { name: "4 stars", exact: true }).click();
    await p.getByRole("button", { name: "Yes", exact: true }).click();
    await p.getByRole("button", { name: "Save to my journal" }).click();
    await p.getByRole("heading", { name: next, exact: true }).waitFor();
    const rows = await p.evaluate(
      async () => await (await fetch("/api/journal")).json(),
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0].entry.sampleScan, true);
    console.log(
      kind +
        ": sample image → real scan → " +
        name +
        " → private journal → " +
        next,
    );
    await ctx.close();
  }
} finally {
  await b.close();
}
