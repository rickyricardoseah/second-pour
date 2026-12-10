import { readdir, readFile, writeFile, mkdir, cp } from "node:fs/promises";
import { join, extname, relative } from "node:path";
import { build } from "esbuild";
const root = "dist";
const assets = {};
const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".png": "image/png",
  ".jpg": "image/jpeg",
};
async function collect(dir) {
  for (const file of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, file.name);
    if (file.isDirectory()) await collect(path);
    else
      assets["/" + relative(root, path)] = [
        mime[extname(path)] ?? "application/octet-stream",
        (await readFile(path)).toString("base64"),
      ];
  }
}
await collect(root);
await mkdir("dist/server", { recursive: true });
const worker = `
import {api} from './server/api.ts'
const assets=${JSON.stringify(assets)}
export default {async fetch(request,env){
  const url=new URL(request.url)
  if(url.pathname.startsWith('/api/') || url.pathname.startsWith('/reader/')){
    try{return await api(request,env)}catch{return Response.json({error:'Journal connection interrupted.'},{status:503,headers:{'Cache-Control':'no-store'}})}
  }
  const asset=assets[url.pathname==='/'?'/index.html':url.pathname]
  if(!asset)return new Response('Page not found',{status:404})
  return new Response(request.method==='HEAD'?null:Uint8Array.from(atob(asset[1]),c=>c.charCodeAt(0)),{headers:{'Content-Type':asset[0],'X-Content-Type-Options':'nosniff','Cache-Control':url.pathname.startsWith('/assets/')?'public, max-age=31536000, immutable':'no-cache'}})
}}
`;
await build({
  stdin: { contents: worker, resolveDir: process.cwd(), loader: "ts" },
  banner: { js: "const Buffer = Uint8Array;" },
  bundle: true,
  format: "esm",
  target: "es2022",
  outfile: "dist/server/index.js",
});
await mkdir("dist/.openai", { recursive: true });
await cp(".openai/hosting.json", "dist/.openai/hosting.json");

await cp("drizzle", "dist/drizzle", { recursive: true });
