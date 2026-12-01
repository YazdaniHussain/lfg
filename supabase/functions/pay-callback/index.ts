// pay-callback: on phones Razorpay runs in "redirect mode" (no pop-ups, which
// in-app browsers can't handle). When the player finishes paying, Razorpay
// sends the browser here (a form POST) with the result. We:
//  1. check Razorpay's signature and ask Razorpay that the money arrived;
//  2. book it right away (fulfil_payment) - the booking never depends on the
//     app being told;
//  3. send the browser to the website's /pay-done page ("Back to LFG").
// No login here (Razorpay calls it); the signature is the proof.
// Deployed with --no-verify-jwt for that reason.

import { admin, fulfil, moneyArrived, razorpay, signatureOk, type RzpPayment } from "../_shared/razorpay.ts";

const WEB_URL = Deno.env.get("LFG_WEB_URL") ?? "https://lfg-turf.expo.app";

// Only links back into the LFG app / website are allowed (no open redirect).
function safeReturn(r: string | null): string {
  if (r && /^(lfg|exp|exps):\/\//.test(r)) return r;
  if (r && /^https:\/\/lfg-turf(--[a-z0-9-]+)?\.expo\.app\//.test(r)) return r;
  return "";
}

const done = (web: string, params: Record<string, string>) =>
  new Response(null, { status: 303, headers: { Location: `${web}/pay-done?${new URLSearchParams(params)}` } });

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const paymentId = url.searchParams.get("p") ?? "";
  const back = safeReturn(url.searchParams.get("r"));
  // the website that opened the payment (test site or main site)
  const web = /^https:\/\/lfg-turf(--[a-z0-9-]+)?\.expo\.app$/.test(url.searchParams.get("w") ?? "") ? url.searchParams.get("w")! : WEB_URL;

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return done(web, { status: "error", r: back, p: paymentId });
  }
  const rzpPaymentId = String(form.get("razorpay_payment_id") ?? "");
  const orderId = String(form.get("razorpay_order_id") ?? "");
  const signature = String(form.get("razorpay_signature") ?? "");

  // Razorpay reports a failed / abandoned payment with error fields instead.
  if (!rzpPaymentId || !orderId || !signature) {
    return done(web, { status: "failed", r: back, p: paymentId });
  }

  try {
    const { data: payment } = await admin.from("payments").select("id, amount, razorpay_order_id").eq("id", paymentId).maybeSingle();
    if (!payment || payment.razorpay_order_id !== orderId || !(await signatureOk(orderId, rzpPaymentId, signature))) {
      return done(web, { status: "error", r: back, p: paymentId });
    }
    const rzp = await razorpay<RzpPayment>("GET", `/payments/${rzpPaymentId}`);
    if (!(await moneyArrived(rzp, orderId, payment.amount))) {
      return done(web, { status: "failed", r: back, p: paymentId });
    }
    const result = await fulfil(payment.id, rzpPaymentId);
    return done(web, { status: result.ok ? "paid" : "refunded", r: back, p: paymentId });
  } catch (e) {
    console.error("pay-callback:", e instanceof Error ? e.message : e);
    // process-refunds re-checks unconfirmed paid orders, so nothing is lost
    return done(web, { status: "error", r: back, p: paymentId });
  }
});
