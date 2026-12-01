// pay-start: the app wants to pay for a booking / tournament entry.
//  1. start_payment (as the player): the database works out the price with a
//     dry run of the real booking (so the app can't change it).
//  2. Free -> already booked, done.
//  3. Otherwise create a Razorpay order for exactly that amount and hand the
//     app what the checkout needs. No money moves here.

import { admin, asUser, caller, CORS, keyId, razorpay, razorpayReady, reply } from "../_shared/razorpay.ts";

const PURPOSES = ["book_slot", "book_slots", "join_slot", "register_tournament", "lock_huddle"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const user = await caller(req);
  if (!user) return reply({ error: "Please log in." }, 401);
  if (!razorpayReady()) return reply({ error: "Payments aren't set up yet." }, 503);

  let purpose = "";
  let params: unknown = {};
  try {
    const body = await req.json();
    purpose = String(body.purpose ?? "");
    params = body.params ?? {};
  } catch {
    return reply({ error: "Bad request." }, 400);
  }
  if (!PURPOSES.includes(purpose)) return reply({ error: "Unknown payment." }, 400);

  // 1-2. Price (and all booking checks) as this player.
  const { data, error } = await asUser(user.token).rpc("start_payment", { p_purpose: purpose, p_params: params });
  if (error) return reply({ error: error.message }, 400); // e.g. "Sorry, someone just booked this slot."
  const started = data as { free?: boolean; result?: unknown; payment_id?: string; amount?: number };
  if (started.free) return reply({ free: true, result: started.result });

  // 3. A Razorpay order for exactly that amount (in paise).
  try {
    const order = await razorpay<{ id: string }>("POST", "/orders", {
      amount: started.amount! * 100,
      currency: "INR",
      receipt: started.payment_id, // our payment id (36 characters, the limit is 40)
      notes: { lfg_payment: started.payment_id },
    });
    await admin.rpc("attach_razorpay_order", { p_payment_id: started.payment_id, p_order_id: order.id });
    return reply({ payment_id: started.payment_id, order_id: order.id, amount: started.amount, key_id: keyId() });
  } catch (e) {
    console.error("pay-start:", e instanceof Error ? e.message : e);
    return reply({ error: "Couldn't start the payment. Please try again." }, 502);
  }
});
