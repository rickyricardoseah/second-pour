import { bottles, type Kind } from "./catalogue.ts";

import { corroboratedRegions, detectLabelRegions } from "./label-regions.ts";
import type { Crop } from "./label-photo";

export interface Fact {
  label: string;
  value: string;
}
export interface Reading {
  fields: Fact[];
  name: string;
  details: string;
  kind: Kind;
  style: string;
  evidence: string;
  method: string;
}
interface Line {
  text: string;
  confidence: number;
  height: number;
}
const matches: Array<[string, RegExp[]]> = [
  ["hakkaisan", [/hakkaisan|八海山/i, /honjozo|本醸造/i, /tokubetsu|特別/i]],
  ["dassai", [/\bdassa[il1]\b|獺祭/i, /\b45\b|四割五分/]],
  ["tengumai", [/tengumai|天狗舞/i, /yamahai|山廃/i, /junmai|純米/i]],
  ["cloudy", [/cloudy\s*bay/i, /sauvignon\s*blanc/i]],
  ["drloosen", [/dr\.?\s*l\b/i, /riesling/i]],
  ["guigal", [/guigal/i, /cotes?\s*du\s*rhone/i, /rouge/i]],
];
const grape =
  /\b(?:cabernet sauvignon|sauvignon blanc|chardonnay|pinot noir|pinot grigio|chenin blanc|merlot|syrah|shiraz|riesling|malbec|tempranillo|grenache|garnacha|zinfandel|pinotage|sangiovese)\b/i;
const classification =
  /junmai(?:\s+daiginjo|\s+ginjo)?|daiginjo|honjozo|純米大吟醸|純米吟醸|純米酒|本醸造|大吟醸/i;
const origin =
  /\b(?:marlborough|mosel|bourgogne|bourgogne aligoté|burgundy|bordeaux|chianti(?: classico)?|côtes du rhône|chablis|rioja|priorat|barossa valley|napa valley|sonoma coast|champagne|new zealand|australia|france|italy|argentina|spain|niigata|yamaguchi|hyogo|kyoto|ishikawa|japan)\b/gi;
const modifier =
  /nigori|sparkling|alcohol.removed|effervescent|\bros[ée]\b|nama\b|にごり|発泡/i;
export function interpret(lines: Line[], hint: Kind): Reading {
  const readable = lines
    .filter((l) => l.confidence >= 46 && /[\p{L}\p{N}]/u.test(l.text))
    .slice(0, 35);
  const text = readable.map((l) => l.text).join("\n");
  const flat = text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, " ");
  const candidates = modifier.test(text)
    ? []
    : matches.filter(([, tests]) => tests.every((re) => re.test(flat)));
  const bottle =
    candidates.length === 1
      ? bottles.find((b) => b.id === candidates[0][0])
      : undefined;
  const variety = text.match(grape)?.[0],
    grade = text.match(classification)?.[0];
  const kind = bottle?.kind ?? (grade ? "Sake" : variety ? "Wine" : hint);
  const year = text.match(/\b(?:19\d{2}|20[012]\d)\b/)?.[0];
  const abv = text.match(
    /(?:(?:less than|fewer than|under|below|up to|at most|at least|more than|over)\s+|[<>≤≥]\s*)?\b\d{1,2}(?:[.,]\d)?\s*%/i,
  )?.[0];
  const volume = text.match(/\b\d+(?:[.,]\d+)?\s*(?:ml|cl|l)\b/i)?.[0];
  const places = [...new Set([...text.matchAll(origin)].map((m) => m[0]))];
  const description = text.match(
    /alcohol[- ]removed(?: +effervescent)?(?: +riesling)?/i,
  )?.[0];
  const character = text.match(
    /\b(?:extra brut|brut nature|brut|off[- ]dry|dry|trocken|demi-sec)\b/i,
  )?.[0];
  const fields: Fact[] = [];
  const fact = (label: string, value?: string) => {
    if (value) fields.push({ label, value: value.replace(/\s+/g, " ").trim() });
  };
  fact("Grape", variety);
  fact("Classification", grade);
  fact("Label wording", description);
  fact("Style wording", character);
  fact("Place on label", places.join(", "));
  fact("Vintage", year);
  fact("Alcohol", abv);
  fact("Volume", volume);
  const ignored =
    /\b(?:contains|sulfites|sulphites|government|warning|imported|bottled|product of|alcohol|removed|remover|vol\.?|estate bottled|effervescent|with bubbles|dry|trocken|brut|750\s*ml|720\s*ml)\b/i;
  const hasAnchor = Boolean(
    variety ||
    grade ||
    year ||
    abv ||
    volume ||
    places.length ||
    /winery|vineyards?|ch[aâ]teau|domaine|酒造|清酒|日本酒/i.test(text),
  );
  const names = readable.filter(
    (l) =>
      l.confidence >= 62 &&
      l.text.length <= 75 &&
      !ignored.test(l.text) &&
      !/[^\p{L}\p{M}\p{N} .,'’&()-]/u.test(l.text) &&
      (l.text.match(/\p{L}/gu)?.length ?? 0) >= 3 &&
      ![variety, grade, ...places].some(
        (v) => v?.toLowerCase() === l.text.toLowerCase(),
      ) &&
      (hasAnchor ||
        (l.text.length >= 5 && l.confidence >= 82 && readable.length >= 2)),
  );
  const largest = [...names].sort(
    (a, b) => b.height * b.confidence - a.height * a.confidence,
  )[0];
  const chosen = largest ? [largest] : [];
  // On two-line labels the producer frequently precedes the cuvée. Keep both
  // only when both are reliably legible and resemble short proper names.
  if (
    largest &&
    names.length === 2 &&
    names.every(
      (l) =>
        l.confidence >= 78 &&
        l.text.length <= 32 &&
        l.text.split(/\s+/).length <= 4,
    )
  )
    chosen.splice(0, 1, ...names);
  const title = chosen.map((l) => l.text).join(" ");
  const name =
    candidates.length > 1
      ? ""
      : (bottle?.name ??
        (title
          ? [
              title,
              variety && !title.toLowerCase().includes(variety.toLowerCase())
                ? variety
                : "",
            ]
              .filter(Boolean)
              .join(" ")
          : ""));
  const details = fields.map((f) => f.value).join(" · ");
  const style = grade
    ? /ginjo|吟醸/i.test(grade)
      ? "Ginjo / Daiginjo"
      : /honjozo|本醸造/i.test(grade)
        ? "Honjozo"
        : "Junmai"
    : /riesling|chenin blanc/i.test(variety ?? "")
      ? "Aromatic white"
      : /sauvignon blanc|pinot grigio/i.test(variety ?? "")
        ? "Crisp white"
        : /pinot noir/i.test(variety ?? "")
          ? "Light red"
          : /cabernet sauvignon|shiraz|malbec/i.test(variety ?? "")
            ? "Full-bodied red"
            : "";
  return {
    name: name.slice(0, 160),
    details: details.slice(0, 250),
    kind,
    style,
    fields,
    evidence: text.slice(0, 1500),
    method: "Neural text recognition",
  };
}
export async function readLabel(
  blob: Blob,
  kind: Kind,
  onProgress: (s: string) => void,
  signal: AbortSignal,
  detectSize?: { width: number; height: number; visual: Crop[] },
  mixedLineup = false,
): Promise<Reading | { regions: Crop[] }> {
  const { createWorker, OEM, PSM } = await import("tesseract.js");
  signal.throwIfAborted();
  let worker: Awaited<ReturnType<typeof createWorker>> | undefined;
  let rejectFailure: (e: Error) => void = () => {};
  const failure = new Promise<never>((_, reject) => {
    rejectFailure = reject;
  });
  const cancel = () => rejectFailure(Error("Reading cancelled."));
  signal.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(
    () =>
      rejectFailure(
        Error(
          "The reader timed out. Try a closer crop or enter the label below.",
        ),
      ),
    90000,
  );
  let ended = false;
  try {
    const run = async () => {
      worker = await createWorker(
        kind === "Sake" || mixedLineup ? ["eng", "jpn"] : ["eng"],
        OEM.LSTM_ONLY,
        {
          workerPath: new URL("/reader/worker.min.js", location.origin).href,
          workerBlobURL: false,
          corePath: new URL("/reader/core.wasm.js", location.origin).href,
          langPath: new URL("/reader", location.origin).href,
          cachePath: "second-pour-ocr-v1",
          logger: (m) => {
            if (!ended)
              onProgress(
                m.status === "recognizing text"
                  ? "Reading the label · " + Math.round(m.progress * 100) + "%"
                  : "Loading the label reader…",
              );
          },
          errorHandler: () =>
            rejectFailure(
              Error(
                "The label reader could not start. Try again or enter the details below.",
              ),
            ),
        },
      );
      if (ended) {
        await worker.terminate();
        throw Error("Reading cancelled.");
      }
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
      const recognize = async (
        input: Blob | HTMLCanvasElement,
        findLabels = false,
      ) => {
        const result = await worker!.recognize(
          input,
          {},
          { blocks: true, text: true },
        );
        if (findLabels && detectSize) {
          const words = (result.data.blocks ?? []).flatMap((block) =>
            block.paragraphs.flatMap((paragraph) =>
              paragraph.lines.flatMap((line) => line.words),
            ),
          );
          const visual = corroboratedRegions(
            detectSize.visual,
            words,
            detectSize.width,
            detectSize.height,
          );
          if (visual.length > 1) return { regions: visual };
          const regions = detectLabelRegions(
            words,
            detectSize.width,
            detectSize.height,
          );
          if (regions.length > 1) return { regions };
          const text = result.data.text
            .normalize("NFD")
            .replace(/\p{M}/gu, "")
            .replace(/\s+/g, " ");
          if (
            matches.filter(([, criteria]) =>
              criteria.every((re) => re.test(text)),
            ).length > 1
          )
            return { regions: [] };
        }
        const lines = (result.data.blocks ?? []).flatMap((b) =>
          b.paragraphs.flatMap((p) =>
            p.lines.map((l) => ({
              text: l.text.trim(),
              confidence: l.confidence,
              height: l.bbox.y1 - l.bbox.y0,
            })),
          ),
        );
        return interpret(lines, kind);
      };
      const first = await recognize(blob, Boolean(detectSize));
      if ("regions" in first) return first;
      if (first.name || first.fields.length || signal.aborted) return first;
      // A whole-bottle photo can leave the label very small. Examine the
      // bottle body at higher scale, always inside the user's selected region.
      const image = new Image(),
        url = URL.createObjectURL(blob);
      try {
        image.src = url;
        await image.decode();
        const w = image.naturalWidth * 0.66,
          h = image.naturalHeight * 0.72;
        const scale = Math.min(4, 1600 / Math.max(w, h));
        const zoom = document.createElement("canvas");
        zoom.width = Math.round(w * scale);
        zoom.height = Math.round(h * scale);
        zoom
          .getContext("2d")!
          .drawImage(
            image,
            image.naturalWidth * 0.17,
            image.naturalHeight * 0.24,
            w,
            h,
            0,
            0,
            zoom.width,
            zoom.height,
          );
        const second = await recognize(zoom);
        return "regions" in second || second.name || second.fields.length
          ? second
          : first;
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    return await Promise.race([run(), failure]);
  } finally {
    ended = true;
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
    if (worker) await worker.terminate();
  }
}
