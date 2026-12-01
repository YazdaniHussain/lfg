// Paying with Razorpay (045). One function for every kind of payment:
//   pay-start (server: price + Razorpay order) -> Razorpay checkout ->
//   pay-confirm (server: checks with Razorpay, then books it).
// The price is always worked out on the server; the app only shows it.

import { openCheckout } from "@/lib/checkout";
import { supabase } from "@/lib/supabase";

export type PaymentPurpose = "book_slot" | "book_slots" | "join_slot" | "register_tournament" | "lock_huddle";
export type PaidResult = { booking_ids: string[]; entry_id: string | null };

// Edge Function errors carry our message in the response body.
async function invoke<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    const context = (error as { context?: Response }).context;
    const message = await context
      ?.json()
      .then((j: { error?: string }) => j.error)
      .catch(() => null);
    throw new Error(message ?? "Payment failed. Please try again.");
  }
  return data as T;
}

export class PaymentCancelled extends Error {
  constructor() {
    super("Payment cancelled. Nothing was charged.");
  }
}

export async function payFor(purpose: PaymentPurpose, params: Record<string, unknown>, description: string): Promise<PaidResult> {
  const started = await invoke<{ free?: boolean; result?: PaidResult; payment_id: string; order_id: string; amount: number; key_id: string }>(
    "pay-start",
    { purpose, params }
  );
  if (started.free && started.result) return started.result; // Rs 0: already booked

  const paid = await openCheckout({
    keyId: started.key_id,
    orderId: started.order_id,
    paymentId: started.payment_id,
    amount: started.amount,
    description,
  });
  if (paid.status === "returned") return waitForPayment(started.payment_id);
  if (paid.status !== "paid") throw new PaymentCancelled();

  const confirmed = await invoke<{ ok: boolean; result?: PaidResult; error?: string }>("pay-confirm", {
    payment_id: started.payment_id,
    ...paid,
  });
  if (!confirmed.ok || !confirmed.result) {
    throw new Error(`${confirmed.error ?? "The booking couldn't be completed"}. Your money is being refunded in full.`);
  }
  return confirmed.result;
}

// Phones: the server books it as soon as Razorpay reports back. Ask it how
// the payment ended (a few tries, in case Razorpay is a moment slow).
async function waitForPayment(paymentId: string): Promise<PaidResult> {
  for (let i = 0; i < 8; i++) {
    const { data } = await supabase.from("payments").select("status, result, error").eq("id", paymentId).maybeSingle();
    if (data?.status === "fulfilled") return data.result as PaidResult;
    if (data?.status === "refunded") throw new Error(`${data.error ?? "The booking couldn't be completed"}. Your money is being refunded in full.`);
    await new Promise((r) => setTimeout(r, i === 0 ? 500 : 1500));
  }
  // Not paid (closed early), or Razorpay is still working on it.
  sendRefundsNow(); // makes the server re-check paid-but-unconfirmed orders
  throw new Error("Payment not completed. If money was taken, LFG books or refunds it automatically within a few minutes (see My games).");
}

// Send queued refunds now (after a cancel; also on app start). Never throws.
export function sendRefundsNow() {
  supabase.functions.invoke("process-refunds", { body: {} }).catch(() => undefined);
}
