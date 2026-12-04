// music-search: songs for stories (Audius, free, no key) and their timed lyrics
// (LRCLIB, free, no key), through our server so the app only talks to us. Logged-in users only.
//   { q?: "chill" }                        -> { tracks: [...] } (empty q = popular this week)
//   { lyrics: { title, artist, duration } } -> { lines: [{ t, line }] } timed lyrics from LRCLIB (free, no key), or []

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

const APP = "LFG";
type AudiusTrack = {
  id: string;
  title: string;
  duration: number;
  user?: { name?: string };
  artwork?: Record<string, string> | null;
  is_streamable?: boolean;
  stream_conditions?: unknown;
};
// "[01:02.50] some words" -> { t: 62.5, line: "some words" }
function parseLrc(text: string) {
  const lines: { t: number; line: string }[] = [];
  for (const row of text.split("\n")) {
    const m = row.match(/^\[(\d+):(\d+(?:\.\d+)?)\]\s*(.*)$/);
    if (m && m[3].trim()) lines.push({ t: Number(m[1]) * 60 + Number(m[2]), line: m[3].trim().slice(0, 120) });
  }
  return lines;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: user } = await admin.auth.getUser(token);
  if (!user?.user) return reply({ error: "Please log in." }, 401);

  let body: { q?: string; lyrics?: { title?: string; artist?: string; duration?: number } } = {};
  try {
    body = await req.json();
  } catch {
    // empty body = popular songs
  }

  // Timed lyrics (only songs LRCLIB knows have them).
  if (body.lyrics) {
    const p = new URLSearchParams({
      track_name: String(body.lyrics.title ?? "").slice(0, 100),
      artist_name: String(body.lyrics.artist ?? "").slice(0, 100),
      duration: String(Math.round(Number(body.lyrics.duration) || 0)),
    });
    try {
      const res = await fetch(`https://lrclib.net/api/get?${p}`, {
        headers: { "User-Agent": "LFG app (story music)" },
        signal: AbortSignal.timeout(8_000),
      });
      if (!res.ok) return reply({ lines: [] });
      const json = await res.json();
      return reply({ lines: json.syncedLyrics ? parseLrc(json.syncedLyrics) : [] });
    } catch {
      return reply({ lines: [] });
    }
  }

  // Songs from Audius: free, no key; every song streams at its /stream link.
  const q = String(body.q ?? "")
    .trim()
    .slice(0, 50);
  const api = "https://api.audius.co/v1/tracks";
  const url = q
    ? `${api}/search?${new URLSearchParams({ query: q, app_name: APP, limit: "25" })}`
    : `${api}/trending?app_name=${APP}&limit=25`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return reply({ tracks: [] });
    const json = await res.json();
    const tracks = ((json.data ?? []) as AudiusTrack[])
      .filter((t) => t.is_streamable !== false && !t.stream_conditions) // skip paid / locked songs
      .map((t) => ({
        id: t.id,
        title: t.title,
        artist: t.user?.name ?? "",
        cover: t.artwork?.["480x480"] ?? null,
        audio: `${api}/${t.id}/stream?app_name=${APP}`,
        duration: Number(t.duration) || 0,
      }));
    return reply({ tracks });
  } catch {
    return reply({ tracks: [] });
  }
});
