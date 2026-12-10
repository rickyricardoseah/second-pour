// Only public, pinned model and runtime files are fetched; uploads never reach the CDN.
const base = "https://cdn.jsdelivr.net/npm/";
const paths: Record<string, [string, string]> = {
  "/reader/worker.min.js": [
    "tesseract.js@7.0.0/dist/worker.min.js",
    "text/javascript",
  ],
  "/reader/core.wasm.js": [
    "tesseract.js-core@7.0.0/tesseract-core-lstm.wasm.js",
    "text/javascript",
  ],
  "/reader/eng.traineddata.gz": [
    "@tesseract.js-data/eng@1.0.0/4.0.0_best_int/eng.traineddata.gz",
    "application/octet-stream",
  ],
  "/reader/jpn.traineddata.gz": [
    "@tesseract.js-data/jpn@1.0.0/4.0.0_best_int/jpn.traineddata.gz",
    "application/octet-stream",
  ],
};
export async function readerAsset(request: Request) {
  const target = paths[new URL(request.url).pathname];
  if (!target || request.method !== "GET")
    return new Response(null, { status: 404 });
  const upstream = await fetch(base + target[0]);
  if (!upstream.ok)
    return new Response("Reader file unavailable", { status: 503 });
  return new Response(upstream.body, {
    headers: {
      "Content-Type": target[1],
      "Cache-Control": "public, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
