// What Razorpay's checkout needs, and what comes back.
export type CheckoutOptions = {
  keyId: string; // the PUBLIC Razorpay key (rzp_test_...); the secret stays on the server
  orderId: string;
  paymentId: string; // our payment row
  amount: number; // whole rupees (shown on the page)
  description: string; // e.g. "Red Soil Arena · Sat 6 PM"
};

export type CheckoutResult =
  | { status: "paid"; razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }
  | { status: "cancelled" }
  // phones: the browser closed; the server already knows the outcome, ask it
  | { status: "returned" };
