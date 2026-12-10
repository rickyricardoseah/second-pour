export interface Crop {
  left: number;
  top: number;
  width: number;
  height: number;
}
export const full: Crop = { left: 0, top: 0, width: 1, height: 1 };
export function raster(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(Error("Photo conversion failed.")),
      "image/jpeg",
      quality,
    ),
  );
}
function surface(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const ctx = c.getContext("2d", { alpha: false });
  if (!ctx) throw Error("This browser could not open the photo editor.");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  return { c, ctx };
}
async function asImage(blob: Blob) {
  const url = URL.createObjectURL(blob),
    img = new Image();
  try {
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}
export async function openPhoto(file: File) {
  if (file.size > 48 * 1024 * 1024)
    throw Error(
      "This file exceeds 48 MB. Crop it in Photos or choose a smaller copy.",
    );
  if (!file.size)
    throw Error("That file is empty. Choose a photo of the label.");
  const header = new Uint8Array(await file.slice(0, 64).arrayBuffer());
  const signature = String.fromCharCode(...header);
  const heif =
    signature.slice(4, 8) === "ftyp" &&
    /heic|heix|hevc|hevx|mif1|msf1/.test(signature);
  const jpeg = header[0] === 255 && header[1] === 216;
  const png = header[0] === 137 && signature.slice(1, 4) === "PNG";
  const webp =
    signature.startsWith("RIFF") && signature.slice(8, 12) === "WEBP";
  if (!heif && !jpeg && !png && !webp)
    throw Error("Choose a JPEG, PNG, WebP, HEIC or HEIF photo.");
  let image: HTMLImageElement;
  try {
    image = await asImage(file);
  } catch {
    if (!heif) throw Error("This photo could not be opened. Try another copy.");
    const { heicTo } = await import("heic-to/csp");
    try {
      image = await asImage(
        await heicTo({ blob: file, type: "image/jpeg", quality: 0.94 }),
      );
    } catch {
      throw Error(
        "This HEIC could not be decoded. Export a JPEG from Photos or enter the label below.",
      );
    }
  }
  const scale = Math.min(
    1,
    3200 / Math.max(image.naturalWidth, image.naturalHeight),
  );
  const { c, ctx } = surface(
    image.naturalWidth * scale,
    image.naturalHeight * scale,
  );
  ctx.drawImage(image, 0, 0, c.width, c.height);
  const thumbnail = surface(
    c.width * Math.min(1, 700 / c.width),
    c.height * Math.min(1, 700 / c.width),
  );
  thumbnail.ctx.drawImage(c, 0, 0, thumbnail.c.width, thumbnail.c.height);
  return {
    canvas: c,
    preview: URL.createObjectURL(await raster(thumbnail.c, 0.82)),
    heif,
  };
}
export async function cropPhoto(photo: HTMLCanvasElement, area: Crop) {
  const w = photo.width * area.width,
    h = photo.height * area.height;
  if (w < 20 || h < 20) throw Error("Select a larger area around the label.");
  const scale = Math.min(1, 2000 / Math.max(w, h));
  const { c, ctx } = surface(w * scale, h * scale);
  ctx.drawImage(
    photo,
    area.left * photo.width,
    area.top * photo.height,
    w,
    h,
    0,
    0,
    c.width,
    c.height,
  );
  return raster(c, 0.9);
}
