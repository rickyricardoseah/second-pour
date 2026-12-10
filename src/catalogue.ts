export type Kind = "Sake" | "Wine";
export type Order = "Yes" | "Maybe" | "No";
export interface Bottle {
  id: string;
  name: string;
  kind: Kind;
  place: string;
  label: string;
  profile: string;
  comparisonCue: string;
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
      "Look for steamed rice on the nose. On the palate, this sake is typically light in body and dry, with a clean finish.",
    comparisonCue: "compare the weight of the sake on your tongue with how long the rice flavour lingers",
    traits: ["Light", "Rice-like"],
  },
  {
    id: "dassai",
    name: "Dassai 45",
    kind: "Sake",
    place: "Yamaguchi, Japan",
    label: "Dassai 45 · Junmai Daiginjo",
    profile:
      "Pear and melon are typical ginjo aromas. The palate is often silky and relatively light. A fruit aroma can be vivid even when the sake tastes dry.",
    comparisonCue: "smell for pear or melon, then taste for sweetness as a separate sensation",
    traits: ["Fruity", "Light", "Floral"],
  },
  {
    id: "tengumai",
    name: "Tengumai Yamahai Junmai",
    kind: "Sake",
    place: "Ishikawa, Japan",
    label: "Tengumai · Yamahai Junmai",
    profile:
      "Expect steamed-rice or cereal aromas, a fuller body and a savoury palate. Look for umami, the lingering savoury taste you might recognise from broth.",
    comparisonCue: "compare the weight on your tongue with the savoury flavour that lingers after swallowing",
    traits: ["Rich", "Savoury", "Rice-like"],
  },
  {
    id: "cloudy",
    name: "Cloudy Bay Sauvignon Blanc",
    kind: "Wine",
    place: "Marlborough, New Zealand",
    label: "Cloudy Bay · Marlborough Sauvignon Blanc",
    profile:
      "Look for citrus and tropical fruit on the nose. The palate is typically dry with high acidity. Notice whether the fruit flavour persists after the initial mouthwatering sensation.",
    comparisonCue: "look for citrus on the nose, then notice how strongly your mouth waters after a sip",
    traits: ["Citrus", "Tropical fruit", "Bright acidity", "Light body"],
  },
  {
    id: "drloosen",
    name: "Dr. L Riesling",
    kind: "Wine",
    place: "Mosel, Germany",
    label: "Dr. L · Mosel Riesling",
    profile:
      "Expect orchard-fruit aromas and a light body. A little residual sweetness often balances bright acidity. Look for sweetness on the tongue and a separate mouthwatering response.",
    comparisonCue: "compare the apple-like fruit aroma with the balance of sweetness and mouthwatering acidity",
    traits: ["Orchard fruit", "Light body", "Bright acidity", "Citrus"],
  },
  {
    id: "guigal",
    name: "E. Guigal Côtes du Rhône Rouge",
    kind: "Wine",
    place: "Rhône Valley, France",
    label: "E. Guigal · Côtes du Rhône · Rouge",
    profile:
      "Expect dark fruit and spice on the nose, with a fuller body and noticeable tannin on the palate. Follow the fruit flavour into the finish while the gums may still feel dry.",
    comparisonCue: "compare the weight on your tongue with the drying grip of tannin on your gums",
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
  const reason = disliked
    ? `Since ${verdict}, try a different profile and ${bottle.comparisonCue}.`
    : match
      ? `You noticed “${match.toLowerCase()}”, a trait in this bottle’s guide, so ${bottle.comparisonCue} on your next tasting.`
      : `Given your ${entry.stars}/5 rating, try this ${entry.kind.toLowerCase()} and ${bottle.comparisonCue}.`;
  return { bottle, reason };
}
