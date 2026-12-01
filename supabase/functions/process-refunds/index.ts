// process-refunds: the app calls this after cancelling (and on start), so
// money goes back quickly. It:
//  1. sends every queued refund to Razorpay (amount - cancellation fee);
//  2. catches payments that went through but were never confirmed (e.g. the
//     app was closed during checkout): if Razorpay has the money, book it,
//     or refund it if the booking isn't possible any more.
// Safe for anyone logged in to call: it only does work the database queued.

import { admin, caller, CORS, fulfil, moneyArrived, razorpay, razorpayReady, reply, sendRefunds, type RzpPayment } from "../_shared/razorpay.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (!(await caller(req))) return reply({ error: "Please log in." }, 401);
  if (!razorpayReady()) return reply({ ok: true, skipped: true });

  // 2. Unconfirmed orders between 3 minutes and 1 day old.
  const { data: stuck } = await admin
    .from("payments")
    .select("id, amount, razorpay_order_id")
    .eq("status", "created")
    .not("razorpay_order_id", "is", null)
    .lt("created_at", new Date(Date.now() - 3 * 60 * 1000).toISOString())
    .gt("created_at", new Date(Date.now() - 24 * 3600 * 1000).toISOString())
    .limit(10);
  let caught = 0;
  const seen: string[] = []; // Razorpay statuses found (for checking, no personal data)
  for (const p of stuck ?? []) {
    try {
      const list = await razorpay<{ items: RzpPayment[] }>("GET", `/orders/${p.razorpay_order_id}/payments`);
      for (const rzp of list.items ?? []) {
        seen.push(`${rzp.status}:${rzp.amount === p.amount * 100 ? "amount-ok" : "amount-differs"}`);
        if (await moneyArrived(rzp, p.razorpay_order_id!, p.amount)) {
          await fulfil(p.id, rzp.id);
          caught++;
          break;
        }
      }
    } catch (e) {
      console.error("process-refunds check:", e instanceof Error ? e.message : e);
    }
  }

  // 1. Refunds.
  await sendRefunds();
  return reply({ ok: true, checked: stuck?.length ?? 0, seen, caught });
});
