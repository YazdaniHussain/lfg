// gif-search: GIF and sticker search for chats, through our server so the GIPHY key
// (an Edge Function secret) never reaches the app. Logged-in users only.
// Returns just what the picker needs: GIPHY media links and sizes.

import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

type GiphyImage = { url?: string; width?: string; height?: string };
type GiphyGif = { id: string; title?: string; images?: { fixed_width?: GiphyImage; fixed_width_small?: GiphyImage } };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  // Only logged-in LFG users can search.
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: user } = await admin.auth.getUser(token);
  if (!user?.user) return reply({ error: "Please log in." }, 401);

  const key = Deno.env.get("GIPHY_API_KEY");
  if (!key) return reply({ gifs: [], notReady: true }); // the key isn't set up yet

  let q = "";
  let offset = 0;
  let type: "gifs" | "stickers" = "gifs"; // stickers = GIPHY's transparent meme stickers
  try {
    const body = await req.json();
    q = String(body.q ?? "").trim().slice(0, 50);
    if (body.type === "stickers") type = "stickers";
    offset = Math.max(0, Math.min(500, Number(body.offset) || 0));
  } catch {
    // empty body = trending
  }

  const params = new URLSearchParams({ api_key: key, limit: "24", offset: String(offset), rating: "pg-13" });
  if (q) params.set("q", q);
  const url = `https://api.giphy.com/v1/${type}/${q ? "search" : "trending"}?${params}`;

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) {
      console.error("gif-search: giphy status", res.status);
      return reply({ gifs: [] });
    }
    const json = await res.json();
    const gifs = ((json.data ?? []) as GiphyGif[])
      .map((g) => {
        const big = g.images?.fixed_width;
        const small = g.images?.fixed_width_small ?? big;
        if (!big?.url || !small?.url) return null;
        return {
          id: g.id,
          title: (g.title ?? "").slice(0, 80),
          url: big.url.split("?")[0], // what's sent in chat
          preview: small.url.split("?")[0], // what the picker shows
          width: Number(big.width) || 200,
          height: Number(big.height) || 200,
        };
      })
      .filter((g) => g && /^https:\/\/media[0-9]*\.giphy\.com\//.test(g.url));
    return reply({ gifs });
  } catch (e) {
    console.error("gif-search: failed", e instanceof Error ? e.name : "error");
    return reply({ gifs: [] });
  }
});
