// Razorpay's checkout on the web: their script opens a secure payment window
// over the page (UPI apps on phones, UPI ID, cards, netbanking).

import type { CheckoutOptions, CheckoutResult } from "@/lib/checkout-types";

type RazorpayResponse = { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string };
type RazorpayInstance = { open: () => void };
type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayInstance;

let script: Promise<void> | null = null;
function loadScript(): Promise<void> {
  script ??= new Promise<void>((resolve, reject) => {
    const tag = document.createElement("script");
    tag.src = "https://checkout.razorpay.com/v1/checkout.js";
    tag.onload = () => resolve();
    tag.onerror = () => {
      script = null;
      reject(new Error("Couldn't load the payment page. Check your internet."));
    };
    document.body.appendChild(tag);
  });
  return script;
}

// Phones (the /pay page in the in-app browser): "redirect mode". Razorpay
// takes over the whole page (no pop-ups, which in-app browsers can't handle)
// and at the end sends the result straight to our server (callbackUrl), which
// books it and shows "Back to LFG".
export async function openCheckoutRedirect(o: CheckoutOptions, callbackUrl: string): Promise<void> {
  await loadScript();
  const Razorpay = (window as unknown as { Razorpay: RazorpayConstructor }).Razorpay;
  new Razorpay({
    key: o.keyId,
    order_id: o.orderId,
    amount: o.amount * 100,
    currency: "INR",
    name: "LFG",
    description: o.description,
    notes: { lfg_payment: o.paymentId },
    theme: { color: "#C6FF00" },
    redirect: true,
    callback_url: callbackUrl,
  }).open();
}

export async function openCheckout(o: CheckoutOptions): Promise<CheckoutResult> {
  await loadScript();
  const Razorpay = (window as unknown as { Razorpay: RazorpayConstructor }).Razorpay;
  return new Promise<CheckoutResult>((resolve) => {
    const rzp = new Razorpay({
      key: o.keyId,
      order_id: o.orderId,
      amount: o.amount * 100,
      currency: "INR",
      name: "LFG",
      description: o.description,
      notes: { lfg_payment: o.paymentId },
      theme: { color: "#C6FF00" },
      // No name / email / phone sent: Razorpay asks only what it needs.
      handler: (r: RazorpayResponse) => resolve({ status: "paid", ...r }),
      modal: { ondismiss: () => resolve({ status: "cancelled" }), confirm_close: true },
    });
    rzp.open();
  });
}
