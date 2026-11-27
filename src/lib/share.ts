import { Linking, Platform } from "react-native";

import { SPORT_LABELS } from "@/constants/sports";
import { formatRupees } from "@/lib/pricing";
import { formatShortStart } from "@/lib/time";
import type { Sport } from "@/lib/turfs";

// Base address for links in shared messages. After we deploy the web app
// (Step 11), set EXPO_PUBLIC_WEB_URL in .env to the live site. Until then:
// the current web address when running on web, or the local dev address.
function webBaseUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_WEB_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, "");
  if (Platform.OS === "web" && typeof window !== "undefined") return window.location.origin;
  return "http://localhost:8081";
}

export function joinLink(slotId: string): string {
  return `${webBaseUrl()}/join/${slotId}`;
}

// Friends open this to add themselves to a booking ("I'm playing").
export function claimLink(code: string): string {
  return `${webBaseUrl()}/claim/${code}`;
}

// "3 spots left! Cricket at Red Soil Sports Park, Sat 7 PM, ₹100 each. Join on LFG: <link>"
// (or "... Sat 7 PM, free to join. ..." when the host made it free)
export function joinShareText(params: {
  slotId: string;
  spotsLeft: number;
  sports: Sport[];
  turfName: string;
  startsAt: string;
  pricePerSpot: number;
}): string {
  const spots = `${params.spotsLeft} ${params.spotsLeft === 1 ? "spot" : "spots"} left!`;
  const sport = params.sports.map((s) => SPORT_LABELS[s]).join("/");
  const price = params.pricePerSpot > 0 ? `${formatRupees(params.pricePerSpot)} each` : "free to join";
  return (
    `${spots} ${sport} at ${params.turfName}, ${formatShortStart(params.startsAt)}, ` +
    `${price}. Join on LFG: ${joinLink(params.slotId)}`
  );
}

// Opens WhatsApp (app on phones, WhatsApp Web on computers) with the message
// typed in. The user picks the chat and taps send; we never send anything ourselves.
export async function shareToWhatsApp(text: string): Promise<void> {
  const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
  if (Platform.OS === "web") {
    window.open(url, "_blank", "noopener"); // new tab, so LFG stays open
    return;
  }
  await Linking.openURL(url);
}
