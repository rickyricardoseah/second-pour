import jpeg from "jpeg-js";

const maxTransfer = 4 * 1024 * 1024;
const maxImageBytes = 700 * 1024;
const longestSide = 1600;
const problem = (error: string, status: number) =>
  Response.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );

async function readImage(request: Request) {
  if (Number(request.headers.get("Content-Length")) > maxTransfer) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxTransfer) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.length;
  }
  return bytes;
}

// Browsers orient and crop the original first. The Worker independently validates
// the upload and produces a bounded JPEG, dropping EXIF and location metadata.
export async function prepareLabel(request: Request) {
  if (request.method !== "POST") return problem("Use a photo upload.", 405);
  if (request.headers.get("Origin") !== new URL(request.url).origin)
    return problem("Open the scanner on Second Pour.", 403);
  if (request.headers.get("Content-Type") !== "image/jpeg")
    return problem("The scanner needs a JPEG after conversion.", 415);
  const bytes = await readImage(request);
  if (!bytes)
    return problem(
      "The selected area is too large. Crop closer to the label.",
      413,
    );
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8)
    return problem("This photo could not be decoded.", 422);
  try {
    const image = jpeg.decode(bytes, {
      useTArray: true,
      maxResolutionInMP: 5,
      maxMemoryUsageInMB: 72,
      tolerantDecoding: false,
    });
    let scale = Math.min(1, longestSide / Math.max(image.width, image.height));
    for (let attempt = 0; attempt < 3; attempt++) {
      const width = Math.max(1, Math.round(image.width * scale)),
        height = Math.max(1, Math.round(image.height * scale));
      const data = new Uint8Array(width * height * 4);
      for (let y = 0; y < height; y++) {
        const row =
          Math.min(image.height - 1, Math.floor(y / scale)) * image.width;
        for (let x = 0; x < width; x++) {
          const source =
            (row + Math.min(image.width - 1, Math.floor(x / scale))) * 4;
          const dest = (y * width + x) * 4;
          data[dest] = image.data[source];
          data[dest + 1] = image.data[source + 1];
          data[dest + 2] = image.data[source + 2];
          data[dest + 3] = 255;
        }
      }
      const encoded = jpeg.encode(
        { data, width, height },
        attempt === 0 ? 82 : 74,
      ).data;
      if (encoded.byteLength <= maxImageBytes)
        return new Response(new Uint8Array(encoded), {
          headers: {
            "Content-Type": "image/jpeg",
            "Cache-Control": "private, no-store",
            "X-Label-Width": String(width),
            "X-Label-Height": String(height),
            "X-Content-Type-Options": "nosniff",
          },
        });
      scale *= 0.74;
    }
    return problem("Crop closer to one label and try again.", 413);
  } catch {
    return problem(
      "This image could not be prepared. Try a closer crop or another photo.",
      422,
    );
  }
}
