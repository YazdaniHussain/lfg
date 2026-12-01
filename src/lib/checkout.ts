// Razorpay's checkout on phones: it runs in a web page, so we open LFG's own
// /pay page (on the LFG website) in the in-app browser. Razorpay's result goes
// straight to our server (pay-callback), which books it; then "Back to LFG"
// (lfg://pay-return, or exp://.../pay-return in Expo Go) closes the browser.
// Works in Expo Go and in the APK, with no extra native code.

import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";

import type { CheckoutOptions, CheckoutResult } from "@/lib/checkout-types";

// The LFG website that hosts /pay (not a secret).
const WEB_URL = process.env.EXPO_PUBLIC_WEB_URL ?? "https://lfg-turf.expo.app";

export async function openCheckout(o: CheckoutOptions): Promise<CheckoutResult> {
  const back = Linking.createURL("pay-return");
  const page =
    `${WEB_URL}/pay?` +
    new URLSearchParams({ k: o.keyId, o: o.orderId, p: o.paymentId, a: String(o.amount), d: o.description, r: back }).toString();

  // Returns when "Back to LFG" is tapped, or the browser is closed.
  await WebBrowser.openAuthSessionAsync(page, back);
  // Our server has already checked and booked it (pay-callback); the app
  // simply asks the server how it went.
  return { status: "returned" };
}
