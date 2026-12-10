import type { Crop } from "./label-photo";

export interface LabelWord {
  text: string;
  confidence: number;
  bbox: { x0: number; y0: number; x1: number; y1: number };
}
type Box = LabelWord["bbox"];
function bounds(words: LabelWord[]): Box {
  const boxes = words.map((w) => w.bbox);
  return {
    x0: Math.min(...boxes.map((b) => b.x0)),
    x1: Math.max(...boxes.map((b) => b.x1)),
    y0: Math.min(...boxes.map((b) => b.y0)),
    y1: Math.max(...boxes.map((b) => b.y1)),
  };
}
function looksLikeLabel(words: LabelWord[], stacked: boolean) {
  if (words.length < 2) return false;
  const text = words.map((word) => word.text).join(" ");
  if (!/[\p{L}]{2}/u.test(text)) return false;
  const anchor =
    /\b(wine|vineyards?|winery|domaine|riesling|sauvignon|chardonnay|merlot|pinot|cuvée|junmai|ginjo|honjozo|sake|dassai|shiraz|syrah|malbec|cabernet|tempranillo|grenache)\b|酒|吟醸|純米/i;
  if (anchor.test(text)) return true;
  // Stacked text often belongs to one bottle: an upper brand and a lower
  // vintage or volume are not, by themselves, evidence of two labels.
  return (
    !stacked &&
    words.length >= 3 &&
    /\b(?:19|20)\d{2}\b|\d\s*(?:ml|cl|%)/i.test(text)
  );
}
export function detectLabelRegions(
  words: LabelWord[],
  width: number,
  height: number,
): Crop[] {
  const legible = words.filter(
    (w) => w.confidence >= 48 && /[\p{L}\p{N}]/u.test(w.text),
  );
  if (!width || !height || legible.length < 4) return [];
  function split(group: LabelWord[]): LabelWord[][] {
    let bestGap = 0;
    let parts: [LabelWord[], LabelWord[]] | undefined;
    for (const vertical of [false, true]) {
      const start = vertical ? "y0" : "x0",
        end = vertical ? "y1" : "x1";
      const ordered = [...group].sort((a, b) => a.bbox[start] - b.bbox[start]);
      const size = vertical ? height : width;
      let edge = ordered[0].bbox[end];
      for (let i = 1; i < ordered.length; i++) {
        const gap = (ordered[i].bbox[start] - edge) / size;
        if (gap > Math.max(bestGap, vertical ? 0.14 : 0.065)) {
          const a = ordered.slice(0, i),
            b = ordered.slice(i);
          if (looksLikeLabel(a, vertical) && looksLikeLabel(b, vertical)) {
            parts = [a, b];
            bestGap = gap;
          }
        }
        edge = Math.max(edge, ordered[i].bbox[end]);
      }
    }
    return parts ? parts.flatMap(split) : [group];
  }
  const groups = split(legible);
  if (groups.length < 2) return [];
  return groups.map((group) => {
    const b = bounds(group);
    const left = Math.max(0, b.x0 / width - 0.025),
      top = Math.max(0, b.y0 / height - 0.035);
    return {
      left,
      top,
      width: Math.min(1, b.x1 / width + 0.025) - left,
      height: Math.min(1, b.y1 / height + 0.035) - top,
    };
  });
}

// Lettering may be too small or stylised for OCR at lineup scale. Look for
// separate islands of detail, including the silhouette of a distant bottle.
export function visualLabelRegions(photo: HTMLCanvasElement): Crop[] {
  const scale = Math.min(1, 360 / Math.max(photo.width, photo.height));
  const thumbnail = document.createElement("canvas");
  const w = (thumbnail.width = Math.round(photo.width * scale));
  const h = (thumbnail.height = Math.round(photo.height * scale));
  if (w < 24 || h < 24) return [];
  const ctx = thumbnail.getContext("2d");
  if (!ctx) return [];
  ctx.drawImage(photo, 0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, w, h).data;
  const lum = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    return pixels[i] * 0.299 + pixels[i + 1] * 0.587 + pixels[i + 2] * 0.114;
  };
  const islands: Box[] = [];
  for (let x = 0; x < w; x++) {
    const edges: number[] = [];
    for (let y = 1; y < h - 1; y++) {
      if (Math.abs(lum(x, y - 1) - lum(x, y + 1)) > 26) edges.push(y);
    }
    if (edges.length < Math.max(3, h * 0.025)) continue;
    const previous = islands.at(-1);
    const first = edges[0],
      last = edges[edges.length - 1];
    if (previous && x - previous.x1 < w * 0.08) {
      previous.x1 = x;
      previous.y0 = Math.min(previous.y0, first);
      previous.y1 = Math.max(previous.y1, last);
    } else islands.push({ x0: x, x1: x, y0: first, y1: last });
  }
  const areas = islands.filter(
    (b) => b.x1 - b.x0 >= w * 0.05 && b.y1 - b.y0 >= h * 0.16,
  );
  if (areas.length < 2) return [];
  return areas.map((b, i) => {
    const padX = Math.max(0.05 * w, (b.x1 - b.x0) * 0.35);
    const padY = Math.max(0.06 * h, (b.y1 - b.y0) * 0.18);
    const left =
      Math.max(i ? (areas[i - 1].x1 + b.x0) / 2 : 0, b.x0 - padX) / w;
    const right =
      Math.min(
        i + 1 < areas.length ? (areas[i + 1].x0 + b.x1) / 2 : w,
        b.x1 + padX,
      ) / w;
    const top = Math.max(0, b.y0 - padY) / h;
    return {
      left,
      top,
      width: right - left,
      height: Math.min(1, (b.y1 + padY) / h) - top,
    };
  });
}
export function corroboratedRegions(
  areas: Crop[],
  words: LabelWord[],
  width: number,
  height: number,
): Crop[] {
  return areas.filter((area) =>
    words.some((word) => {
      if (word.confidence < 25 || !/[\p{L}\p{N}]/u.test(word.text))
        return false;
      const x = (word.bbox.x0 + word.bbox.x1) / (2 * width);
      const y = (word.bbox.y0 + word.bbox.y1) / (2 * height);
      return (
        x >= area.left &&
        x <= area.left + area.width &&
        y >= area.top &&
        y <= area.top + area.height
      );
    }),
  );
}
