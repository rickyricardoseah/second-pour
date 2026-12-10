import { icon } from "./icons";
import type { Kind } from "./catalogue";
import { cropPhoto, full, openPhoto, type Crop } from "./label-photo";
import type { Reading } from "./label-read";

const accept =
  "image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif";
const bounds = (n: number) => Math.max(0, Math.min(1, n));
const presets: Record<string, Crop> = {
  Full: full,
  Left: { left: 0, top: 0, width: 0.43, height: 1 },
  Middle: { left: 0.29, top: 0, width: 0.42, height: 1 },
  Right: { left: 0.57, top: 0, width: 0.43, height: 1 },
};
export function sampleButton(kind: Kind, attribute: string) {
  return `<button type="button" ${attribute} class="sample-button"><img alt="" src="/samples/${kind.toLowerCase()}.jpg"><span>Scan sample ${kind.toLowerCase()} label</span></button>`;
}
export class LabelScanner extends HTMLElement {
  private sample = false;
  private photo?: Awaited<ReturnType<typeof openPhoto>>;
  private region: Crop = { ...full };
  private reading?: Reading;
  private hosted = false;
  private sequence = 0;
  private controller?: AbortController;
  private start?: { x: number; y: number };
  private ui<E extends HTMLElement>(selector: string) {
    return this.querySelector<E>(selector)!;
  }
  connectedCallback() {
    this.innerHTML = `<section class="scanner"><div class="scanner-title">${icon("camera")}<h3>Read a bottle label</h3></div><p class="muted">Photograph one label, or choose a photo and select the bottle.</p><div class="scan-actions"><label class="scan-pick">${icon("camera")}Take a photo<input type="file" data-photo="camera" accept="image/*,.heic,.heif" capture="environment"></label><label class="scan-pick">${icon("upload")}Upload photo<input type="file" data-photo="upload" accept="${accept}"></label>${sampleButton(this.dataset.kind === "Wine" ? "Wine" : "Sake", 'data-scan="sample"')}</div><small class="scan-formats">JPEG, PNG, WebP or iPhone HEIC · up to 48 MB</small><div class="scan-edit" hidden><div class="scan-stage"><img alt="Your uploaded bottle label" draggable="false"><div class="crop-outline"></div></div><p class="muted">Drag around one label, or choose an area.</p><div class="scan-presets" aria-label="Select a bottle in the photo">${Object.keys(
      presets,
    )
      .map(
        (k) =>
          `<button type="button" data-area="${k}" aria-pressed="${k === "Full"}">${k}</button>`,
      )
      .join(
        "",
      )}</div><div class="scan-actions"><button type="button" class="primary" data-scan="read">${icon("eye")}Analyse label</button><button type="button" class="text-button" data-scan="remove">Remove photo</button></div><small class="scan-formats" data-disclosure>Only the selected area is sent to Second Pour. Your journal stores the confirmed text.</small></div><p class="scan-status" role="status" aria-live="polite"></p><div class="scan-result" hidden></div></section>`;
    void fetch("/api/label/mode", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { hosted: false }))
      .then((mode) => {
        if (!this.isConnected) return;
        this.hosted = mode.hosted === true;
        if (this.hosted)
          this.ui("[data-disclosure]").textContent =
            "The selected crop is sent to OpenAI for identification. Your journal stores the confirmed text.";
      })
      .catch(() => {});
    this.onclick = (e) => {
      e.stopPropagation();
      const b = (e.target as HTMLElement).closest("button");
      if (!b) return;
      if (b.dataset.area) {
        this.setCrop({ ...presets[b.dataset.area] }, b.dataset.area);
        return;
      }
      switch (b.dataset.scan) {
        case "sample":
          void this.scanSample();
          break;
        case "remove":
          this.reset();
          this.status("Photo removed.");
          break;
        case "read":
          void this.analyse();
          break;
        case "use":
          if (this.reading)
            this.dispatchEvent(
              new CustomEvent("bottle-read", {
                detail: { ...this.reading, sample: this.sample },
                bubbles: true,
              }),
            );
          break;
      }
    };
    this.oninput = (e) => e.stopPropagation();
    this.onchange = (e) => {
      const input = e.target as HTMLInputElement;
      if (!input.files?.[0]) return;
      const file = input.files[0];
      input.value = "";
      void this.open(file);
    };
    const stage = this.ui<HTMLElement>(".scan-stage");
    const point = (e: PointerEvent) => {
      const rect = stage.getBoundingClientRect();
      return {
        x: bounds((e.clientX - rect.left) / rect.width),
        y: bounds((e.clientY - rect.top) / rect.height),
      };
    };
    stage.onpointerdown = (e) => {
      if (!this.photo || e.button !== 0) return;
      stage.setPointerCapture(e.pointerId);
      this.start = point(e);
    };
    stage.onpointermove = (e) => {
      if (!this.start) return;
      const to = point(e);
      const w = Math.abs(to.x - this.start.x),
        h = Math.abs(to.y - this.start.y);
      if (w < 0.035 || h < 0.035) return;
      this.setCrop(
        {
          left: Math.min(to.x, this.start.x),
          top: Math.min(to.y, this.start.y),
          width: w,
          height: h,
        },
        "",
      );
    };
    stage.onpointerup = stage.onpointercancel = () => {
      this.start = undefined;
    };
  }
  disconnectedCallback() {
    this.dispose();
  }
  private dispose() {
    this.sequence++;
    this.controller?.abort();
    if (this.photo) URL.revokeObjectURL(this.photo.preview);
    this.photo = undefined;
    this.reading = undefined;
  }
  private reset() {
    this.dispose();
    this.ui(".scan-edit").hidden = true;
    this.ui(".scan-result").hidden = true;
    this.ui<HTMLImageElement>(".scan-stage img").removeAttribute("src");
    this.ui<HTMLButtonElement>('[data-scan="read"]').disabled = false;
  }
  private status(message: string) {
    this.ui(".scan-status").textContent = message;
  }
  private setCrop(region: Crop, active: string) {
    if (this.controller) {
      this.controller.abort();
      this.controller = undefined;
    }
    this.region = region;
    this.reading = undefined;
    this.ui(".scan-result").hidden = true;
    this.ui<HTMLButtonElement>('[data-scan="read"]').disabled = false;
    const box = this.ui(".crop-outline");
    Object.assign(box.style, {
      left: region.left * 100 + "%",
      top: region.top * 100 + "%",
      width: region.width * 100 + "%",
      height: region.height * 100 + "%",
    });
    this.querySelectorAll<HTMLButtonElement>("[data-area]").forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.area === active)),
    );
    this.status("");
  }
  async scanSample() {
    this.reset();
    const ticket = this.sequence;
    const kind = this.dataset.kind === "Wine" ? "wine" : "sake";
    this.status("Opening the sample " + kind + " bottle…");
    try {
      const r = await fetch("/samples/" + kind + ".jpg");
      if (!r.ok)
        throw Error("The sample image could not be loaded. Please try again.");
      const file = new File([await r.blob()], kind + "-sample.jpg", {
        type: "image/jpeg",
      });
      if (this.sequence === ticket) await this.open(file, true);
    } catch (err) {
      if (ticket === this.sequence)
        this.status(
          err instanceof Error ? err.message : "Could not load the sample.",
        );
    }
  }
  private async open(file: File, sample = false) {
    this.reset();
    const ticket = this.sequence;
    this.sample = sample;
    this.status("Opening photo…");
    try {
      const decoded = await openPhoto(file);
      if (ticket !== this.sequence) {
        URL.revokeObjectURL(decoded.preview);
        return;
      }
      this.photo = decoded;
      this.ui<HTMLImageElement>(".scan-stage img").alt = sample
        ? "Illustrated sample " + this.dataset.kind + " bottle"
        : "Your uploaded bottle label";
      this.ui<HTMLImageElement>(".scan-stage img").src = decoded.preview;
      this.ui(".scan-edit").hidden = false;
      this.setCrop({ ...full }, "Full");
      if (sample) {
        await this.analyse();
        return;
      }
      this.status(
        decoded.heif
          ? "HEIC photo ready. Select a label to analyse."
          : "Photo ready. Select a label to analyse.",
      );
    } catch (err) {
      if (ticket === this.sequence)
        this.status(
          err instanceof Error
            ? err.message
            : "Photo unavailable. You can enter the label below.",
        );
    }
  }
  private show(result: Reading) {
    this.reading = result;
    const box = this.ui(".scan-result");
    box.hidden = false;
    box.innerHTML =
      '<div class="kicker"></div><h4></h4><dl class="scan-facts"></dl><details><summary>Text read from the label</summary><p class="scan-evidence"></p></details>';
    box.querySelector(".kicker")!.textContent = result.method;
    box.querySelector("h4")!.textContent =
      result.name || "Bottle name uncertain";
    const facts = box.querySelector(".scan-facts")!;
    for (const field of result.fields) {
      const dt = document.createElement("dt"),
        dd = document.createElement("dd");
      dt.textContent = field.label;
      dd.textContent = field.value;
      facts.append(dt, dd);
    }

    box.querySelector(".scan-evidence")!.textContent =
      result.evidence || "No legible text found.";
    if (
      (!this.sample || !result.name) &&
      (result.name || result.fields.length)
    ) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "primary";
      b.dataset.scan = "use";
      b.textContent = result.name
        ? "Use these details"
        : "Use label details only";
      box.append(b);
    }
    this.status(
      result.name
        ? "Check this reading against your bottle."
        : "Try a tighter crop, use better light, or enter the details below.",
    );
  }
  private async analyse() {
    if (!this.photo) return;
    this.controller?.abort();
    const controller = new AbortController(),
      signal = controller.signal;
    this.controller = controller;
    this.reading = undefined;
    this.ui(".scan-result").hidden = true;
    const button = this.ui<HTMLButtonElement>('[data-scan="read"]');
    button.disabled = true;
    this.status("Resizing the selected label…");
    const timer = setTimeout(() => controller.abort("timeout"), 105000);
    try {
      const crop = await cropPhoto(this.photo.canvas, this.region);
      const response = await fetch("/api/label/prepare", {
        method: "POST",
        headers: {
          "Content-Type": "image/jpeg",
          "X-Label-Vision": this.hosted && !this.sample ? "hosted" : "device",
          "X-Label-Kind": this.dataset.kind ?? "Sake",
        },
        body: crop,
        signal,
      });
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw Error(
          error.error ||
            "The photo could not be prepared. Please try a closer crop.",
        );
      }
      const kind = this.dataset.kind === "Wine" ? "Wine" : "Sake";
      let result: Reading;
      if (response.headers.get("Content-Type")?.startsWith("application/json"))
        result = await response.json();
      else {
        const { readLabel } = await import("./label-read");
        result = await readLabel(
          await response.blob(),
          kind,
          (s) => {
            if (!signal.aborted) this.status(s);
          },
          signal,
        );
      }
      if (!signal.aborted) {
        this.show(result);
        if (this.sample && result.name) {
          this.ui(".scan-edit").hidden = true;
          this.dispatchEvent(
            new CustomEvent("sample-read", { detail: result, bubbles: true }),
          );
          this.status(
            "Sample label read. The bottle fields are filled in below.",
          );
        }
      }
    } catch (err) {
      if (!signal.aborted)
        this.status(
          err instanceof Error
            ? err.message
            : "Reading failed. Your bottle can still be entered below.",
        );
      else if (signal.reason === "timeout")
        this.status(
          "Reading timed out. Try a closer crop or enter the label below.",
        );
    } finally {
      clearTimeout(timer);
      if (this.controller === controller) {
        this.controller = undefined;
        button.disabled = false;
      }
    }
  }
}
customElements.define("label-scanner", LabelScanner);
