import {
  analysePrepared,
  hostedVision,
  type BudgetDB,
} from "./label-vision.ts";
import { readerAsset } from "./reader-assets.ts";
import { prepareLabel } from "./label-image.ts";
export interface Env {
  OPENAI_API_KEY?: string;
  VISION_QUOTA?: BudgetDB;
  SUPABASE_URL: string;
  SUPABASE_PUBLISHABLE_KEY: string;
}
type Session = {
  access_token: string;
  refresh_token: string;
  expires_in: number;
};
const json = (data: unknown, status = 200, headers = new Headers()) => {
  headers.set("Cache-Control", "private, no-store");
  return Response.json(data, { status, headers });
};
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export async function api(request: Request, env: Env): Promise<Response> {
  const path = new URL(request.url).pathname;
  if (path.startsWith("/reader/")) return readerAsset(request);
  if (path === "/api/label/mode") return json({ hosted: hostedVision(env) });
  if (path === "/api/label/prepare")
    return analysePrepared(request, await prepareLabel(request), env);
  if (path !== "/api/journal") return json({ error: "Unknown endpoint." }, 404);
  if (!["POST", "GET"].includes(request.method)) return json({}, 405);
  if (
    request.method === "POST" &&
    (request.headers.get("Origin") !== new URL(request.url).origin ||
      !request.headers.get("Content-Type")?.startsWith("application/json"))
  )
    return json({}, 403);
  if (!env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY)
    return json({ error: "Journal connection is unavailable." }, 503);
  const cookies = Object.fromEntries(
    (request.headers.get("Cookie") ?? "")
      .split(/;\s*/)
      .map((s) => s.split("=")),
  );
  const headers = new Headers();
  const sb = (path: string, init: RequestInit = {}, token?: string) =>
    fetch(env.SUPABASE_URL + path, {
      ...init,
      headers: {
        apikey: env.SUPABASE_PUBLISHABLE_KEY,
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
        ...init.headers,
      },
    });
  let token = cookies["__Host-sp_access"];
  const refresh = cookies["__Host-sp_refresh"];
  function keep(session: Session) {
    token = session.access_token;
    const options = "; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=";
    headers.append(
      "Set-Cookie",
      "__Host-sp_access=" +
        token +
        options +
        Math.max(1, session.expires_in - 30),
    );
    headers.append(
      "Set-Cookie",
      "__Host-sp_refresh=" + session.refresh_token + options + 31536000,
    );
  }
  async function renew() {
    const r = await sb("/auth/v1/token?grant_type=refresh_token", {
      method: "POST",
      body: JSON.stringify({ refresh_token: refresh }),
    });
    if (!r.ok) return false;
    keep(await r.json());
    return true;
  }
  const expired = () =>
    json(
      {
        error:
          "Your private session could not be renewed. Reopen this browser and try again.",
      },
      401,
      headers,
    );
  let entry: import("../src/catalogue").Tasting | undefined;
  if (request.method === "POST") {
    const input = await request.text();
    if (input.length > 15000)
      return json({ error: "This tasting is too long." }, 400);
    try {
      entry = JSON.parse(input);
    } catch {
      return json({}, 400);
    }
    if (
      !entry ||
      !uuid.test(entry.id) ||
      !["Sake", "Wine"].includes(entry.kind) ||
      !["example", "own"].includes(entry.source) ||
      typeof entry.bottle !== "string" ||
      !entry.bottle.trim() ||
      entry.bottle.length > 160 ||
      !Number.isInteger(entry.stars) ||
      entry.stars < 1 ||
      entry.stars > 5 ||
      !["Yes", "Maybe", "No"].includes(entry.order) ||
      !Array.isArray(entry.senses) ||
      entry.senses.length > 12 ||
      !entry.senses.every(
        (v: unknown) => typeof v === "string" && v.length <= 40,
      ) ||
      ![entry.label, entry.style, entry.note, entry.temperature].every(
        (v) => typeof v === "string" && v.length <= 2000,
      )
    )
      return json({ error: "Please check the bottle and both verdicts." }, 400);
  }
  let guest = /^[a-f0-9]{64}$/.test(cookies["__Host-sp_guest"] ?? "")
    ? cookies["__Host-sp_guest"]
    : undefined;
  if (!guest && !token) {
    if (refresh) {
      if (!(await renew())) return expired();
    } else if (request.method === "GET") return json([]);
    else {
      const result = await sb("/auth/v1/signup", {
        method: "POST",
        body: '{"data":{}}',
      });
      if (result.ok) keep(await result.json());
      else if (
        (await result.json()).error_code === "anonymous_provider_disabled"
      ) {
        const bytes = crypto.getRandomValues(new Uint8Array(32));
        guest = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(
          "",
        );
        headers.append(
          "Set-Cookie",
          "__Host-sp_guest=" +
            guest +
            "; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=31536000",
        );
      } else
        return json(
          {
            error:
              "A private journal session could not be started. Please try again.",
          },
          503,
        );
    }
  }
  const table = guest ? "guest_tastings" : "tastings";
  const sessionHeaders: Record<string, string> = guest
    ? { "x-journal-session": guest }
    : {};
  const perform = () =>
    entry
      ? sb(
          "/rest/v1/" + table + "?on_conflict=" + (guest ? "user_id,id" : "id"),
          {
            method: "POST",
            headers: {
              ...sessionHeaders,
              Prefer: "resolution=merge-duplicates,return=representation",
            },
            body: JSON.stringify({ id: entry.id, entry }),
          },
          token,
        )
      : sb(
          "/rest/v1/" +
            table +
            "?select=id,entry,created_at&order=created_at.desc",
          { headers: sessionHeaders },
          token,
        );
  let result = await perform();
  if (result.status === 401 && refresh) {
    if (!(await renew())) return expired();
    result = await perform();
  }
  if (!result.ok)
    return json(
      {
        error:
          "Supabase could not " +
          (entry ? "save" : "load") +
          " your journal. Please try again.",
      },
      503,
      headers,
    );
  const rows = await result.json();
  if (entry && rows[0]?.id !== entry.id)
    return json({ error: "Supabase did not confirm the save." }, 503, headers);
  return json(entry ? rows[0] : rows, 200, headers);
}
