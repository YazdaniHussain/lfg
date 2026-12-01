// pay-confirm: Razorpay's checkout says "paid". Never trust that alone:
//  1. the payment must be this player's, for this order;
//  2. Razorpay's signature must match (proves it came from Razorpay);
//  3. we ask Razorpay's API ourselves that the money arrived (right amount);
//  4. then fulfil_payment books it for real (or refunds in full if the
//     booking can't happen any more).

import { admin, caller, CORS, fulfil, moneyArrived, razorpay, reply, signatureOk, type RzpPayment } from "../_shared/razorpay.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const user = await caller(req);
  if (!user) return reply({ error: "Please log in." }, 401);

  let body: { payment_id?: string; razorpay_order_id?: string; razorpay_payment_id?: string; razorpay_signature?: string };
  try {
    body = await req.json();
  } catch {
    return reply({ error: "Bad request." }, 400);
  }
  const { payment_id, razorpay_order_id, razorpay_payment_id, razorpay_signature } = body;
  if (!payment_id || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return reply({ error: "Missing payment details." }, 400);
  }

  // 1. Ours, this player's, this order.
  const { data: payment } = await admin
    .from("payments")
    .select("id, user_id, amount, status, razorpay_order_id, result, error")
    .eq("id", payment_id)
    .maybeSingle();
  if (!payment || payment.user_id !== user.id || payment.razorpay_order_id !== razorpay_order_id) {
    return reply({ error: "Payment not found." }, 404);
  }
  if (payment.status === "fulfilled") return reply({ ok: true, result: payment.result });
  if (payment.status === "refunded") return reply({ ok: false, error: payment.error });

  // 2. Signed by Razorpay?
  if (!(await signatureOk(razorpay_order_id, razorpay_payment_id, razorpay_signature))) {
    return reply({ error: "The payment couldn't be verified." }, 400);
  }

  try {
    // 3. Did the money really arrive?
    const rzp = await razorpay<RzpPayment>("GET", `/payments/${razorpay_payment_id}`);
    if (!(await moneyArrived(rzp, razorpay_order_id, payment.amount))) {
      return reply({ error: "Razorpay hasn't received this payment." }, 402);
    }
    // 4. Book it (or refund it).
    return reply(await fulfil(payment.id, razorpay_payment_id));
  } catch (e) {
    console.error("pay-confirm:", e instanceof Error ? e.message : e);
    // The refunds job checks unfinished paid orders again later.
    return reply({ error: "We couldn't confirm the payment yet. If money was taken, it's booked or refunded automatically within minutes." }, 502);
  }
});
