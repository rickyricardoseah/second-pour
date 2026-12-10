import test from "node:test";
import assert from "node:assert/strict";
import { detectLabelRegions } from "../src/label-regions.ts";
import { interpret } from "../src/label-read.ts";
import { analysePrepared } from "../server/label-vision.ts";
const lines = (...values) =>
  values.map((text) => ({ text, confidence: 93, height: 36 }));
test("sake SKU needs both producer and identifying grade or number", () => {
  assert.equal(interpret(lines("DASSAL 45"), "Sake").name, "Dassai 45");
  assert.notEqual(interpret(lines("DASSAL", "23"), "Sake").name, "Dassai 45");
  assert.equal(interpret(lines("fit"), "Sake").name, "");
});
test("wine facts retain a qualified ABV even when the brand lettering is garbled", () => {
  const read = interpret(
    lines(
      "ALCOHOL-REMOVED EFFERVERSCENT RIESLING",
      "CONTAINS LESS THAN 0.5% ALCOHOL BY VOLUME",
      "DR.",
      "ALCOH@W REMOVER",
      "25.3 0z / 750 ml",
    ),
    "Wine",
  );
  assert.equal(read.name, "");
  assert.equal(
    read.fields.find((f) => f.label === "Alcohol").value,
    "LESS THAN 0.5%",
  );
  assert.equal(read.fields.find((f) => f.label === "Volume").value, "750 ml");
});
test("a legible two-line wine identity preserves producer, cuvée, grape and vintage", () => {
  const read = interpret(
    lines("Wittmann", "100 Hills", "RIESLING", "DRY", "2025"),
    "Wine",
  );
  assert.equal(read.name, "Wittmann 100 Hills RIESLING");
  assert.equal(read.fields.find((f) => f.label === "Vintage").value, "2025");
});
test("without a key or remaining allowance the server returns the local-reader image", async () => {
  const image = new Response(new Uint8Array([255, 216, 255, 217]), {
    headers: { "Content-Type": "image/jpeg" },
  });
  const request = new Request("https://example.test/api/label/prepare", {
    headers: { "X-Label-Vision": "hosted" },
  });
  assert.equal(await analysePrepared(request, image, {}), image);
  const VISION_QUOTA = {
    prepare: () => ({ bind: () => ({ first: async () => null }) }),
  };
  assert.equal(
    await analysePrepared(request, image, {
      OPENAI_API_KEY: "test-only",
      VISION_QUOTA,
    }),
    image,
  );
});

test("multi-label detection keeps the rows of a single label together and separates repeated bottles", () => {
  const label = (x, y) =>
    ["Wittmann", "Riesling", "2025"].map((text, i) => ({
      text,
      confidence: 95,
      bbox: { x0: x, x1: x + 130, y0: y + i * 30, y1: y + i * 30 + 18 },
    }));
  const one = label(50, 40);
  assert.deepEqual(detectLabelRegions(one, 800, 600), []);
  const sideBySide = detectLabelRegions([...one, ...label(470, 72)], 800, 600);
  assert.equal(sideBySide.length, 2);
  assert.ok(sideBySide[0].left + sideBySide[0].width < sideBySide[1].left);
  const stacked = detectLabelRegions([...one, ...label(50, 385)], 800, 600);
  assert.equal(stacked.length, 2);
  assert.ok(stacked[0].top + stacked[0].height < stacked[1].top);
});
