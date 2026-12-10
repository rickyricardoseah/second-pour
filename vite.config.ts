import { defineConfig, loadEnv } from "vite";
import { api } from "./server/api.ts";
export default defineConfig(({ mode }) => {
  const config = loadEnv(mode, process.cwd(), "SUPABASE_");
  return {
    plugins: [
      {
        name: "local-journal",
        configureServer(server) {
          server.middlewares.use(async (req, res, next) => {
            if (
              !req.url?.startsWith("/api/") &&
              !req.url?.startsWith("/reader/")
            )
              return next();
            const url = new URL(
              req.url,
              "http://" + (req.headers.host ?? "localhost:3000"),
            );
            const body: Buffer[] = [];
            for await (const chunk of req) body.push(Buffer.from(chunk));
            const headers = new Headers();
            for (const [name, value] of Object.entries(req.headers))
              if (value)
                headers.set(
                  name,
                  Array.isArray(value) ? value.join(", ") : value,
                );
            try {
              const response = await api(
                new Request(url, {
                  headers,
                  method: req.method,
                  body:
                    req.method === "POST"
                      ? new Uint8Array(Buffer.concat(body))
                      : undefined,
                }),
                {
                  SUPABASE_URL: process.env.SUPABASE_URL || config.SUPABASE_URL,
                  SUPABASE_PUBLISHABLE_KEY:
                    process.env.SUPABASE_PUBLISHABLE_KEY ||
                    config.SUPABASE_PUBLISHABLE_KEY,
                },
              );
              res.statusCode = response.status;
              response.headers.forEach((v, k) => {
                if (k !== "set-cookie") res.setHeader(k, v);
              });
              res.setHeader("set-cookie", response.headers.getSetCookie());
              res.end(await response.text());
            } catch {
              res.statusCode = 503;
              res.end("Journal connection interrupted.");
            }
          });
        },
      },
    ],
  };
});
