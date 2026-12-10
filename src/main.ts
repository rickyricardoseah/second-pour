import { LabelScanner, sampleButton } from "./label-scanner";
import type { Reading } from "./label-read";
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/dm-sans/latin-500.css";
import "@fontsource/dm-sans/latin-600.css";
import "@fontsource/instrument-serif/latin-400.css";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "./style.css";
import {
  example,
  matchedBottle,
  recommend,
  senses,
  styles,
  type Kind,
  type Order,
  type Tasting,
} from "./catalogue";
import { icon } from "./icons";

type Step = "bottle" | "taste" | "reveal" | "saved";
type Row = { id: string; entry: Tasting; created_at: string };
const app = document.querySelector<HTMLElement>("#app")!;
const top = document.querySelector<HTMLElement>("#top")!;
const esc = (v: unknown) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const blank = (kind: Kind = "Sake"): Tasting => ({
  id: crypto.randomUUID(),
  kind,
  source: "example",
  bottle: example(kind).name,
  label: "",
  style: "",
  senses: [],
  temperature: "",
  note: "",
  stars: 0,
  order: "",
});
let entry = blank(),
  step: Step = "bottle",
  view: "tasting" | "journal" = "tasting",
  records: Row[] = [],
  busy = false,
  loaded = false,
  message = "",
  query = "";
let disk = true;
let edited = false;
const readDraft = () => {
  try {
    const raw = JSON.parse(localStorage.getItem("second-pour-draft") ?? "null");
    if (
      raw &&
      ["bottle", "taste", "reveal", "saved"].includes(raw.step) &&
      ["Sake", "Wine"].includes(raw.entry?.kind) &&
      Array.isArray(raw.entry.senses) &&
      typeof raw.entry.bottle === "string"
    ) {
      entry = raw.entry;
      step = raw.step;
      edited = Boolean(raw.edited);
    }
  } catch {
    disk = false;
  }
};
const persist = () => {
  try {
    localStorage.setItem(
      "second-pour-draft",
      JSON.stringify({ entry, step, edited }),
    );
  } catch {
    disk = false;
  }
};
readDraft();
const timeFormat = new Intl.DateTimeFormat("en-SG", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Singapore",
});
function renderTop() {
  top.innerHTML = `<div class="top-inner"><a class="brand" href="#tasting" aria-label="Second Pour tasting table"><img src="/icon.svg" alt=""><span>Second Pour</span></a><nav aria-label="Main"><a href="#tasting" class="${view === "tasting" ? "active" : ""}" ${view === "tasting" ? 'aria-current="page"' : ""}>${icon("pen")}Tasting table</a><a href="#journal" class="${view === "journal" ? "active" : ""}" ${view === "journal" ? 'aria-current="page"' : ""}>${icon("journal")}My journal</a></nav></div>`;
}
function hero() {
  return `<section class="hero"><div class="hero-text"><div class="kicker"><span class="rule"></span> Sake &amp; wine journal</div><h1>The tasting <em>table.</em></h1><p>Remember what you liked.<br>Know what to order next.</p></div><div class="hero-art"><img src="/art/${entry.kind.toLowerCase()}.svg" alt="An ink study of a ${entry.kind.toLowerCase()} bottle and glassware"></div></section>`;
}
const flow = ["Bottle", "Taste", "Reveal", "Verdict"];
function progress(n: number) {
  return `<ol class="progress" aria-label="Tasting progress">${flow.map((v, i) => `<li class="${i === n ? "now" : i < n ? "done" : ""}" ${i === n ? 'aria-current="step"' : ""}><span>${i < n ? icon("check") : i + 1}</span>${v}</li>`).join("")}</ol>`;
}
const switcher = () =>
  `<div class="switcher" aria-label="Drink category">${(["Sake", "Wine"] as Kind[]).map((k) => `<button data-kind="${k}" aria-pressed="${entry.kind === k}">${icon(k === "Sake" ? "sake" : "wine")}${k}</button>`).join("")}</div>`;
const action = (id: string, label: string, ic: Parameters<typeof icon>[0]) =>
  `<button class="primary" id="${id}" ${busy ? "disabled" : ""}>${icon(ic)}${label}</button>`;
const button = (id: string, label: string) =>
  `<button class="text-button" id="${id}">${icon("back")}${label}</button>`;
function bottlePage() {
  const guide = example(entry.kind);
  const card = (
    src: "own" | "example",
    title: string,
    sub: string,
    ic: "book" | "bottle",
  ) =>
    `<button class="choice ${entry.source === src ? "selected" : ""}" data-source="${src}" aria-pressed="${entry.source === src}"><span class="choice-top"><span class="choice-icon">${icon(ic)}</span><span class="radio">${entry.source === src ? icon("check") : ""}</span></span><strong>${title}</strong><span class="choice-sub">${sub}</span></button>`;
  return (
    hero() +
    `<section class="sheet"><div class="sheet-meta"><span class="kicker">${icon("edit")} New tasting</span>${switcher()}</div><div class="sheet-body"><h2>Choose your bottle</h2><p class="muted">Start with a guided example or taste a bottle of your own.</p><div class="choices">${card("example", "Try an example", guide.name, "book")}${card("own", "Use my own bottle", "Scan a label or enter its details", "bottle")}</div>${
      entry.source === "own"
        ? `<label-scanner data-kind="${entry.kind}"></label-scanner><div class="manual"><label>Bottle name<input id="bottle-name" maxlength="160" required placeholder="Name on the label" value="${esc(entry.bottle)}"></label><label>Other label details <small>Optional</small><input id="label" maxlength="250" placeholder="Producer, region or vintage" value="${esc(entry.label)}"></label><label>Style <small>Optional</small><select id="style"><option value="">I'm unsure</option>${Object.keys(
            styles[entry.kind],
          )
            .map(
              (s) =>
                `<option ${entry.style === s ? "selected" : ""}>${esc(s)}</option>`,
            )
            .join("")}</select></label></div>`
        : ""
    }<div class="actions">${action("begin", "Start tasting", "pen")}${entry.source === "example" ? sampleButton(entry.kind, 'id="sample-label"') : ""}<span class="hint">${icon(entry.source === "example" ? "clock" : "book")}${entry.source === "example" ? "About 1 minute" : "Your own bottle"}</span></div></div></section>`
  );
}
function miniHeader(label: string) {
  return `<section class="mini"><div><span class="kicker">${icon(entry.kind === "Sake" ? "sake" : "wine")}${entry.sampleScan ? "Sample label" : entry.source === "example" ? "Example bottle" : "Your bottle"} · ${entry.kind}</span><h1>${esc(entry.bottle)}</h1><p>${esc(matchedBottle(entry)?.place ?? (entry.label || "Personal tasting"))}</p></div><img src="/art/${entry.kind.toLowerCase()}.svg" alt=""></section>`;
}
function tastePage() {
  const icons: Parameters<typeof icon>[0][] =
    entry.kind === "Sake"
      ? ["grape", "wheat", "leaf", "rich", "drop", "flower"]
      : ["leaf", "flower", "grape", "sun", "drop", "leaf", "rich", "wheat"];
  const chips = (values: string[], type: string) =>
    values
      .map(
        (v, i) =>
          `<button class="chip" data-${type}="${esc(v)}" aria-pressed="${type === "sense" ? entry.senses.includes(v) : entry.temperature === v}">${icon(type === "sense" ? icons[i] : (["cold", "sun", "flame"] as const)[i])}${esc(v)}</button>`,
      )
      .join("");
  return (
    miniHeader("Taste") +
    progress(1) +
    `<section class="sheet sheet-body"><span class="kicker">${icon("pen")} Your observations</span><h2>What do you notice?</h2><p class="muted">Take a sip. Pick any words that fit, or skip straight to the reveal.</p><div class="chips">${chips(senses[entry.kind], "sense")}</div>${entry.kind === "Sake" ? `<h3>Serving temperature <small>Optional</small></h3><div class="chips">${chips(["Chilled", "Room temperature", "Warm"], "temperature")}</div>` : ""}<label class="note-label">Tasting note <small>Optional</small><textarea id="note" rows="3" maxlength="2000" placeholder="Put the sip into your own words…">${esc(entry.note)}</textarea></label><div class="actions">${action("reveal", "Reveal the guide", "eye")}${button("to-bottle", "Bottle details")}</div></section>`
  );
}
function tastingExercise() {
  const has = (word: string) => entry.senses.includes(word);
  if (entry.kind === "Wine") {
    if (has("Firm tannin")) return "Feel the inside of your cheeks after a sip. Tannin gives a drying grip. Now follow the fruit flavour separately to judge the length of the finish.";
    if (has("Bright acidity")) return "After a sip, notice how much your mouth waters. That is a clue to acidity. Swallow or spit, then notice how long the fruit flavour itself lasts.";
    if (has("Full body") || has("Light body")) return "Body is the weight of the wine on your tongue. Compare that weight with the strength of its aromas. Can you smell it easily even if it feels light?";
    return "Smell first and name one fruit if you can. Then take a sip to assess sweetness and mouthwatering acidity separately. After swallowing or spitting, notice how long the flavour lasts.";
  }
  if (has("Savoury") || has("Rice-like")) return "Smell for steamed rice or cereal, then take a sip. Umami is a savoury taste, like broth. Can you distinguish that taste from the rice aroma and the weight on your tongue?";
  if (has("Fruity") || has("Floral")) return "Smell for a fruit or flower you recognise. Then take a sip and assess sweetness on the tongue. A sake can smell of ripe pear and still taste dry.";
  if (entry.temperature) return "Try a second sip as the temperature changes slightly. Compare the intensity of the aroma and the weight on your tongue, then notice which flavour lasts longest.";
  return "Smell first, then taste for sweetness, acidity and savoury umami. After swallowing or spitting, notice which flavour remains and how quickly it fades.";
}
function comparison() {
  const ref = matchedBottle(entry),
    profile = ref?.profile ?? styles[entry.kind][entry.style];
  return `<div class="comparison"><article class="notes-card"><span class="kicker">${icon("pen")} Your words</span><h3>Your tasting</h3>${entry.senses.length ? `<div class="tags">${entry.senses.map((s) => `<span>${esc(s)}</span>`).join("")}</div>` : ""}${entry.note ? `<p class="written">${esc(entry.note)}</p>` : ""}${entry.temperature ? `<p class="temp">${icon("temp")}${esc(entry.temperature)}</p>` : ""}${!entry.note && !entry.senses.length && !entry.temperature ? "<p>You skipped the observations for this pour.</p>" : ""}</article><article class="guide-card"><span class="kicker">${icon("book")} Guide reference</span><h3>On the label</h3><p>${esc(entry.source === "own" ? [entry.bottle, entry.label].filter(Boolean).join(" · ") : ref?.label)}</p><h3>Expected style</h3><p>${esc(profile ?? "No style reference is available for this bottle. Your observations stand on their own.")}</p><h3>Try a second sip</h3><p>${esc(tastingExercise())}</p></article></div>`;
}
function revealPage() {
  return (
    miniHeader("Reveal") +
    progress(2) +
    `<section class="sheet sheet-body"><span class="kicker">${icon("book")} The reveal</span><h2>Compare your notes</h2><p class="muted">The guide describes a typical style. Your glass has its own story.</p>${comparison()}</section><section class="sheet sheet-body verdict"><span class="kicker">${icon("stamp")} Your verdict</span><h2>Worth a second pour?</h2><h3>How much did you like it?</h3><div class="stars" aria-label="Rating">${[1, 2, 3, 4, 5].map((n) => `<button data-rating="${n}" class="${entry.stars >= n ? "lit" : ""}" aria-label="${n} ${n === 1 ? "star" : "stars"}" aria-pressed="${entry.stars === n}">${icon("star")}</button>`).join("")}<span>${entry.stars ? entry.stars + " / 5" : ""}</span></div><h3>Would you order it again?</h3><div class="chips">${["Yes", "Maybe", "No"].map((v) => `<button class="chip" data-order="${v}" aria-pressed="${entry.order === v}">${v}</button>`).join("")}</div><div class="actions">${action("save", busy ? "Saving…" : edited ? "Save changes" : "Save to my journal", "journal")}${button("to-taste", "My observations")}</div><p class="privacy">${icon("lock")} Your private journal opens in this browser.</p></section>`
  );
}
function savedPage() {
  const next = recommend(entry);
  return (
    miniHeader("Verdict") +
    progress(3) +
    `<section class="sheet sheet-body"><span class="kicker">${icon("check")} Saved to your journal</span><h2>Your verdict</h2><p class="verdict-line"><span class="small-stars">${"★".repeat(entry.stars)}${"☆".repeat(5 - entry.stars)}</span><span>Order again · <b>${entry.order}</b></span></p>${comparison()}<div class="recommend"><span class="kicker">${icon("book")} Guide-based suggestion</span><span class="next-label">Your next bottle</span><h2>${esc(next.bottle.name)}</h2><p>${esc(next.reason)}</p></div><div class="actions">${action("new", "Start another tasting", "plus")}<button class="text-button" id="update">${icon("edit")}Edit verdict</button><a class="text-button" href="#journal">My journal</a></div></section>`
  );
}
function journalRows() {
  const visible = records.filter((r) =>
    r.entry.bottle.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    visible
      .map(
        (r) =>
          `<button class="journal-row" data-open="${esc(r.id)}"><span class="choice-icon">${icon(r.entry.kind === "Sake" ? "sake" : "wine")}</span><span><small>${esc(r.entry.kind)} · ${timeFormat.format(new Date(r.created_at))}</small><strong>${esc(r.entry.bottle)}</strong><span>${r.entry.stars}/5 stars · Order again · ${esc(r.entry.order)}</span></span>${icon("next")}</button>`,
      )
      .join("") || '<p class="muted">No matching bottles.</p>'
  );
}
function journalPage() {
  return `<section class="mini"><div><span class="kicker">${icon("lock")} Private notebook</span><h1>My <em>journal.</em></h1><p>Your saved bottles and verdicts, in this browser.</p></div><img src="/art/sake.svg" alt=""></section><section class="sheet sheet-body"><div class="journal-title"><h2>Saved tastings</h2><span class="count">${records.length}</span></div>${!loaded ? '<p aria-live="polite">Opening your journal…</p>' : message ? '<button class="text-button" id="retry">Try loading again</button>' : !records.length ? `<p class="muted">Your first saved tasting will appear here.</p>${action("resume", "Go to tasting table", "pen")}` : `<label class="search">${icon("search")}<input id="search" type="search" aria-label="Search bottles" value="${esc(query)}" placeholder="Search bottles"></label><div id="rows">${journalRows()}</div>`}</section>`;
}
function render(scroll = false) {
  renderTop();
  app.innerHTML =
    (view === "journal"
      ? journalPage()
      : step === "bottle"
        ? bottlePage()
        : step === "taste"
          ? tastePage()
          : step === "reveal"
            ? revealPage()
            : savedPage()) +
    '<div id="feedback" role="status" aria-live="polite"></div>';
  feedback();
  if (scroll) {
    window.scrollTo({ top: 0 });
    app.focus({ preventScroll: true });
  }
}
function feedback() {
  const el = document.getElementById("feedback");
  if (el) {
    el.textContent = message;
    el.className = message ? "notice" : "";
  }
}
function nextStep(s: Step) {
  step = s;
  message = "";
  persist();
  render(true);
}
async function loadJournal() {
  loaded = false;
  message = "";
  render();
  try {
    const r = await fetch("/api/journal", { cache: "no-store" });
    if (!r.ok) throw new Error();
    records = await r.json();
    if (!Array.isArray(records)) throw new Error();
  } catch {
    records = [];
    message =
      "Your journal could not be loaded. Your saved entries are still in Supabase.";
  }
  loaded = true;
  if (view === "journal") render();
}
function navigate() {
  view = location.hash === "#journal" ? "journal" : "tasting";
  message = "";
  if (view === "journal") void loadJournal();
  else render(true);
}
window.addEventListener("hashchange", navigate);
app.addEventListener("sample-read", (e) => {
  if (view !== "tasting" || step !== "bottle" || entry.source !== "own") return;
  const read = (e as CustomEvent<Reading>).detail;
  entry.kind = read.kind;
  entry.bottle = read.name;
  entry.label = read.details;
  entry.style = read.style;
  entry.sampleScan = true;
  app.querySelector<HTMLInputElement>("#bottle-name")!.value = read.name;
  app.querySelector<HTMLInputElement>("#label")!.value = read.details;
  app.querySelector<HTMLSelectElement>("#style")!.value = read.style;
  persist();
  app.querySelector(".scan-result")?.scrollIntoView({ block: "nearest" });
});
app.addEventListener("bottle-read", (e) => {
  if (view !== "tasting" || step !== "bottle" || entry.source !== "own") return;
  const read = (e as CustomEvent<Reading>).detail;
  entry.sampleScan =
    (e as CustomEvent<Reading & { sample?: boolean }>).detail.sample === true;
  entry.kind = read.kind;
  if (read.name) entry.bottle = read.name;
  entry.label = read.details;
  entry.style = read.style;
  message =
    "Label details applied. Check the fields before starting your tasting.";
  persist();
  render();
  document.querySelector<HTMLInputElement>("#bottle-name")?.focus();
});
app.addEventListener("input", (e) => {
  const el = e.target as HTMLInputElement;
  if (el.id === "search") {
    query = el.value;
    document.querySelector("#rows")!.innerHTML = journalRows();
    return;
  }
  if (el.id === "bottle-name") entry.bottle = el.value;
  if (el.id === "label") entry.label = el.value;
  if (el.id === "style") entry.style = el.value;
  if (el.id === "note") entry.note = el.value;
  persist();
});
app.addEventListener("click", async (e) => {
  const b = (e.target as HTMLElement).closest("button");
  if (!b || busy) return;
  const d = b.dataset;
  if (d.kind && d.kind !== entry.kind) {
    const src = entry.source;
    entry = blank(d.kind as Kind);
    entry.source = src;
    if (src === "own") entry.bottle = "";
    edited = false;
  }
  if (d.source && entry.source !== d.source) {
    entry.sampleScan = false;
    entry.source = d.source as Tasting["source"];
    entry.bottle = entry.source === "example" ? example(entry.kind).name : "";
    entry.label = "";
    entry.style = "";
  }
  if (d.sense) {
    entry.senses = entry.senses.includes(d.sense)
      ? entry.senses.filter((s) => s !== d.sense)
      : [...entry.senses, d.sense];
  }
  if (d.temperature)
    entry.temperature =
      entry.temperature === d.temperature ? "" : d.temperature;
  if (d.rating) entry.stars = Number(d.rating);
  if (d.order) entry.order = d.order as Order;
  if (d.open) {
    const found = records.find((r) => r.id === d.open);
    if (found) {
      entry = structuredClone(found.entry);
      edited = true;
      step = "saved";
      persist();
      location.hash = "tasting";
    }
    return;
  }
  switch (b.id) {
    case "sample-label":
      entry.source = "own";
      entry.bottle = "";
      entry.label = "";
      entry.style = "";
      entry.sampleScan = false;
      persist();
      render();
      const scanner = app.querySelector<LabelScanner>("label-scanner")!;
      scanner.scrollIntoView({ block: "start" });
      void scanner.scanSample();
      return;
    case "begin":
      if (!entry.bottle.trim()) {
        const name = document.querySelector<HTMLInputElement>("#bottle-name");
        name?.reportValidity();
        name?.focus();
        return;
      }
      return nextStep("taste");
    case "reveal":
      return nextStep("reveal");
    case "to-bottle":
      return nextStep("bottle");
    case "to-taste":
      return nextStep("taste");
    case "update":
      edited = true;
      return nextStep("reveal");
    case "new":
      entry = blank(entry.kind);
      edited = false;
      return nextStep("bottle");
    case "retry":
      return void loadJournal();
    case "resume":
      location.hash = "tasting";
      return;
    case "save": {
      if (!entry.stars || !entry.order) {
        message = !entry.stars
          ? "Choose a star rating before saving."
          : "Choose Yes, Maybe, or No before saving.";
        feedback();
        document
          .querySelector<HTMLButtonElement>(
            !entry.stars ? "[data-rating]" : "[data-order]",
          )
          ?.focus();
        return;
      }
      busy = true;
      persist();
      render();
      try {
        const r = await fetch("/api/journal", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(entry),
        });
        const data = await r.json();
        if (!r.ok || data.id !== entry.id)
          throw new Error(
            data.error || "The journal did not confirm the save.",
          );
        edited = true;
        busy = false;
        nextStep("saved");
      } catch (err) {
        busy = false;
        message =
          (err instanceof Error ? err.message : "Saving failed.") +
          " " +
          (disk
            ? "Your notes are kept in this browser."
            : "Your notes are still on this page.") +
          " Try saving again.";
        render();
        document
          .getElementById("feedback")
          ?.scrollIntoView({ block: "nearest" });
      }
      return;
    }
  }
  message = "";
  persist();
  render();
  const target = d.sense
    ? "sense"
    : d.temperature
      ? "temperature"
      : d.rating
        ? "rating"
        : d.order
          ? "order"
          : d.source
            ? "source"
            : d.kind
              ? "kind"
              : "";
  if (target)
    app
      .querySelector<HTMLButtonElement>(
        `[data-${target}="${CSS.escape(d[target]!)}"]`,
      )
      ?.focus({ preventScroll: true });
});
navigate();
