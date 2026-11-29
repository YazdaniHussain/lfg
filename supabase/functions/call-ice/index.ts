// call-ice: the network helpers ("ICE servers") a call needs to connect.
//
// STUN (free, Google) lets two phones find each other on friendly networks.
// TURN relays the call when a mobile network blocks direct connections, and
// also hides each person's network address from the other. TURN needs an
// account with a provider, so its key lives ONLY here, as an Edge Function
// secret, never in the app. Supported (set whichever you have):
//   Cloudflare: CLOUDFLARE_TURN_KEY_ID + CLOUDFLARE_TURN_API_TOKEN
//   Metered:    METERED_APP (e.g. "lfg" for lfg.metered.live) + METERED_API_KEY
// With neither, calls use STUN only (fine on most Wi-Fi, may fail on mobile data).
//
// Only someone in that call, while it's live, gets credentials.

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

type IceServer = { urls: string | string[]; username?: string; credential?: string };
const STUN: IceServer[] = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }];

async function turnServers(): Promise<IceServer[] | null> {
  const cfId = Deno.env.get("CLOUDFLARE_TURN_KEY_ID");
  const cfToken = Deno.env.get("CLOUDFLARE_TURN_API_TOKEN");
  if (cfId && cfToken) {
    const res = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${cfId}/credentials/generate-ice-servers`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ttl: 4 * 3600 }), // the longest a call can last
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`cloudflare ${res.status}`);
    const json = await res.json();
    return json.iceServers as IceServer[];
  }
  const app = Deno.env.get("METERED_APP");
  const key = Deno.env.get("METERED_API_KEY");
  if (app && key) {
    const res = await fetch(`https://${app}.metered.live/api/v1/turn/credentials?apiKey=${encodeURIComponent(key)}`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`metered ${res.status}`);
    return (await res.json()) as IceServer[];
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: user } = await admin.auth.getUser(token);
  if (!user?.user) return reply({ error: "Please log in." }, 401);

  let callId = "";
  try {
    callId = String((await req.json()).callId ?? "");
  } catch {
    // no body
  }
  // Must be one of the two people in a call that's ringing or on. Read the
  // call AS this user, so row security only shows calls they're in.
  const asUser = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: call } = await asUser
    .from("calls")
    .select("caller_id, callee_id, status")
    .eq("id", callId)
    .maybeSingle();
  if (!call || ![call.caller_id, call.callee_id].includes(user.user.id) || !["ringing", "accepted"].includes(call.status)) {
    return reply({ error: "Call not found." }, 403);
  }

  try {
    const turn = await turnServers();
    // relay = true: the app sends the call only through TURN, so neither
    // person ever sees the other's network address.
    return reply(turn ? { iceServers: turn, relay: true } : { iceServers: STUN, relay: false });
  } catch (e) {
    console.error("call-ice:", e instanceof Error ? e.message : e);
    return reply({ iceServers: STUN, relay: false }); // TURN provider down: still try
  }
});
