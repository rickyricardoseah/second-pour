export type Kind = "Sake" | "Wine";
export type Order = "Yes" | "Maybe" | "No";
export interface Bottle {
  id: string;
  name: string;
  kind: Kind;
  place: string;
  label: string;
  profile: string;
  traits: string[];
}
export interface Tasting {
  id: string;
  kind: Kind;
  source: "example" | "own";
  sampleScan?: boolean;
  bottle: string;
  label: string;
  style: string;
  senses: string[];
  temperature: string;
  note: string;
  stars: number;
  order: Order | "";
}
export const bottles: Bottle[] = [
  {
    id: "hakkaisan",
    name: "Hakkaisan Tokubetsu Honjozo",
    kind: "Sake",
    place: "Niigata, Japan",
    label: "Hakkaisan · Tokubetsu Honjozo",
    profile:
      "Typically light and clean, with gentle steamed-rice notes and a dry finish.",
    traits: ["Light", "Rice-like"],
  },
  {
    id: "dassai",
    name: "Dassai 45",
    kind: "Sake",
    place: "Yamaguchi, Japan",
    label: "Dassai 45 · Junmai Daiginjo",
    profile:
      "An aromatic style often associated with pear and melon, a silky texture and a light finish.",
    traits: ["Fruity", "Light", "Floral"],
  },
  {
    id: "tengumai",
    name: "Tengumai Yamahai Junmai",
    kind: "Sake",
    place: "Ishikawa, Japan",
    label: "Tengumai · Yamahai Junmai",
    profile:
      "A fuller, savoury style with deep rice notes and a rounded finish.",
    traits: ["Rich", "Savoury", "Rice-like"],
  },
  {
    id: "cloudy",
    name: "Cloudy Bay Sauvignon Blanc",
    kind: "Wine",
    place: "Marlborough, New Zealand",
    label: "Cloudy Bay · Marlborough Sauvignon Blanc",
    profile:
      "Expect bright citrus and tropical fruit, lively acidity and a fresh finish.",
    traits: ["Citrus", "Tropical fruit", "Bright acidity", "Light body"],
  },
  {
    id: "drloosen",
    name: "Dr. L Riesling",
    kind: "Wine",
    place: "Mosel, Germany",
    label: "Dr. L · Mosel Riesling",
    profile:
      "Often light-bodied and fragrant, with orchard fruit, a little sweetness and bright acidity.",
    traits: ["Orchard fruit", "Light body", "Bright acidity", "Citrus"],
  },
  {
    id: "guigal",
    name: "E. Guigal Côtes du Rhône Rouge",
    kind: "Wine",
    place: "Rhône Valley, France",
    label: "E. Guigal · Côtes du Rhône · Rouge",
    profile:
      "A fuller red with dark fruit, spice and a noticeable tannic grip.",
    traits: ["Dark fruit", "Full body", "Firm tannin"],
  },
];
export const senses: Record<Kind, string[]> = {
  Sake: ["Fruity", "Rice-like", "Light", "Rich", "Savoury", "Floral"],
  Wine: [
    "Citrus",
    "Orchard fruit",
    "Dark fruit",
    "Tropical fruit",
    "Bright acidity",
    "Light body",
    "Full body",
    "Firm tannin",
  ],
};
export const styles: Record<Kind, Record<string, string>> = {
  Sake: {
    Junmai:
      "Often rice-forward, with a rounded texture. Junmai covers many different styles.",
    "Ginjo / Daiginjo":
      "Often fragrant and delicate, with fruit or floral aromas.",
    Honjozo: "Often light and clean, with subtle grain notes.",
  },
  Wine: {
    "Crisp white": "Often citrusy with fresh acidity and a light body.",
    "Aromatic white": "Often fragrant, with floral or orchard-fruit notes.",
    "Light red": "Often red-fruited, with a lighter body and gentle tannins.",
    "Full-bodied red":
      "Often rich in dark fruit, with more weight and noticeable tannin.",
  },
};
export function example(kind: Kind) {
  return bottles.find((b) => b.kind === kind)!;
}
export function matchedBottle(entry: Tasting) {
  return bottles.find(
    (b) =>
      b.kind === entry.kind &&
      b.name.toLowerCase() === entry.bottle.trim().toLowerCase(),
  );
}
export function recommend(entry: Tasting): { bottle: Bottle; reason: string } {
  const current = matchedBottle(entry);
  const choices = bottles.filter(
    (b) => b.kind === entry.kind && b.id !== current?.id,
  );
  const disliked = entry.order === "No" || entry.stars <= 2;
  const traits = new Set([...entry.senses, ...(current?.traits ?? [])]);
  const overlap = (b: Bottle) => b.traits.filter((t) => traits.has(t)).length;
  const fit = (b: Bottle) =>
    b.traits.filter((t) => entry.senses.includes(t)).length;
  choices.sort((a, b) =>
    disliked ? overlap(a) - overlap(b) : fit(b) - fit(a),
  );
  const bottle = choices[0];
  const match = bottle.traits.find((t) => entry.senses.includes(t));
  const verdict =
    entry.order === "No"
      ? "you would pass on another pour"
      : `you rated this ${entry.stars}/5`;
  const direction = bottle.traits
    .slice(0, 2)
    .map((x) => x.toLowerCase())
    .join(" and ");
  const reason = disliked
    ? `Since ${verdict}, explore a different bottle with a ${direction} profile.`
    : match
      ? `You noticed “${match.toLowerCase()}” in this pour, a quality also found in the guide for this bottle.`
      : `Given your ${entry.stars}/5 rating, try another ${entry.kind.toLowerCase()} with a ${direction} profile.`;
  return { bottle, reason };
}
