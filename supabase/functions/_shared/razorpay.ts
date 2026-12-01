// Shared by the payment Edge Functions: talking to Razorpay and to our
// database with the server key. The Razorpay key + secret exist ONLY here,
// as Edge Function secrets (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET).

import { createClient } from "npm:@supabase/supabase-js@2";

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

export const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

// A database client acting AS the logged-in user (row security applies).
export const asUser = (token: string) =>
  createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

// Who is calling? (null = not logged in)
export async function caller(req: Request) {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data } = await admin.auth.getUser(token);
  return data?.user ? { id: data.user.id, token } : null;
}

export const keyId = () => Deno.env.get("RAZORPAY_KEY_ID") ?? "";
const keySecret = () => Deno.env.get("RAZORPAY_KEY_SECRET") ?? "";
export const razorpayReady = () => !!keyId() && !!keySecret();

// Call Razorpay's API (basic auth with key id + secret).
export async function razorpay<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const res = await fetch(`https://api.razorpay.com/v1${path}`, {
    method,
    headers: {
      Authorization: "Basic " + btoa(`${keyId()}:${keySecret()}`),
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error?.description ?? `Razorpay error ${res.status}`);
  return json as T;
}

// Razorpay signs "order_id|payment_id" with our secret (HMAC-SHA256). If the
// signature matches, the payment really came through Razorpay for that order.
export async function signatureOk(orderId: string, paymentId: string, signature: string): Promise<boolean> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(keySecret()), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${orderId}|${paymentId}`));
  const hex = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
  // compare without stopping at the first difference (no timing hints)
  if (hex.length !== signature.length) return false;
  let diff = 0;
  for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ signature.charCodeAt(i);
  return diff === 0;
}

export type RzpPayment = { id: string; order_id: string; amount: number; currency: string; status: string };

// Make sure Razorpay really has this money for this order: captured (taken)
// or authorized (we capture it now). Returns false if not.
export async function moneyArrived(p: RzpPayment, orderId: string, rupees: number): Promise<boolean> {
  if (p.order_id !== orderId || p.amount !== rupees * 100 || p.currency !== "INR") return false;
  if (p.status === "captured") return true;
  if (p.status === "authorized") {
    const done = await razorpay<RzpPayment>("POST", `/payments/${p.id}/capture`, { amount: p.amount, currency: "INR" });
    return done.status === "captured";
  }
  return false;
}

// Book it for real (fulfil_payment in 045). If that fails, the database
// queued a full refund; send it right away.
export async function fulfil(paymentId: string, razorpayPaymentId: string) {
  const { data, error } = await admin.rpc("fulfil_payment", { p_payment_id: paymentId, p_razorpay_payment_id: razorpayPaymentId });
  if (error) throw new Error(error.message);
  const result = data as { ok: boolean; result?: unknown; error?: string };
  if (!result.ok) await sendRefunds();
  return result;
}

// Send queued refunds to Razorpay (each one is claimed by one caller only).
export async function sendRefunds() {
  const { data } = await admin.rpc("claim_refunds");
  for (const r of (data ?? []) as { refund_id: string; razorpay_payment_id: string | null; amount: number }[]) {
    try {
      if (r.amount <= 0 || !r.razorpay_payment_id) {
        // nothing to send back (the whole amount was the cancellation fee)
        await admin.rpc("finish_refund", { p_refund_id: r.refund_id, p_ok: true, p_amount: 0, p_razorpay_refund_id: null, p_error: null });
        continue;
      }
      const refund = await razorpay<{ id: string }>("POST", `/payments/${r.razorpay_payment_id}/refund`, {
        amount: r.amount * 100,
        notes: { lfg_refund: r.refund_id },
      });
      await admin.rpc("finish_refund", { p_refund_id: r.refund_id, p_ok: true, p_amount: r.amount, p_razorpay_refund_id: refund.id, p_error: null });
    } catch (e) {
      await admin.rpc("finish_refund", {
        p_refund_id: r.refund_id,
        p_ok: false,
        p_amount: null,
        p_razorpay_refund_id: null,
        p_error: e instanceof Error ? e.message.slice(0, 300) : "refund failed",
      });
    }
  }
}
