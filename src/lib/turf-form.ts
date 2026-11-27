// Checks for each step of the "List a turf" form. They match submit_turf in
// 008_submit_turf.sql, so owners see problems before the database rejects them.
// Each returns a message, or null when the step is fine.

import { playersNeeded } from "@/lib/pricing";
import type { Sport } from "@/lib/turfs";

export type FormState = {
  name: string;
  sports: Sport[];
  isOutdoor: boolean | null;
  address: string;
  lat: number | null;
  lng: number | null;
  length: string; // text boxes hold text; converted to numbers on submit
  width: string;
  maxPlayers: string;
  pricePerPerson: string;
  pricePerHour: string;
  openHour: number;
  closeHour: number;
  licenceNumber: string;
  licencePath: string | null;
  photoPaths: string[];
  confirmed: boolean;
};

const num = (text: string) => (text.trim() === "" ? NaN : Number(text));
const between = (value: number, min: number, max: number) =>
  Number.isFinite(value) && value >= min && value <= max;

export function checkBasics(f: FormState): string | null {
  if (f.name.trim().length < 3 || f.name.trim().length > 60) return "Turf name must be 3 to 60 characters.";
  if (f.sports.length === 0) return "Pick the sport(s) played here.";
  if (f.isOutdoor === null) return "Choose indoor or outdoor.";
  if (f.address.trim().length < 10) return "Enter the full address (at least 10 characters).";
  return null;
}

export function checkLocation(f: FormState): string | null {
  if (f.lat === null || f.lng === null) return "Place the pin on your turf.";
  return null;
}

export function checkPricing(f: FormState): string | null {
  if (!between(num(f.length), 10, 200) || !between(num(f.width), 10, 200)) {
    return "Length and width must be between 10 and 200 metres.";
  }
  if (!Number.isInteger(num(f.maxPlayers)) || !between(num(f.maxPlayers), 2, 30)) {
    return "Max players must be a whole number from 2 to 30.";
  }
  if (!Number.isInteger(num(f.pricePerPerson)) || !between(num(f.pricePerPerson), 1, 5000)) {
    return "Price per person must be ₹1 to ₹5,000 (whole rupees).";
  }
  if (!Number.isInteger(num(f.pricePerHour)) || !between(num(f.pricePerHour), 1, 50000)) {
    return "Price per hour must be ₹1 to ₹50,000 (whole rupees).";
  }
  const fair = fairPriceCheck(f);
  if (fair && !fair.ok) {
    return `A full individual game (${fair.max} x ₹${fair.perPerson} = ₹${fair.full}) must earn at least your whole-turf price of ₹${fair.perHour}.`;
  }
  if (f.closeHour <= f.openHour) return "Closing time must be after opening time.";
  return null;
}

// Fair prices (same rule as the database, 018): max players x price per person
// must be at least the whole-turf price. null until all three numbers are typed.
export function fairPriceCheck(f: Pick<FormState, "maxPlayers" | "pricePerPerson" | "pricePerHour">) {
  const max = num(f.maxPlayers);
  const perPerson = num(f.pricePerPerson);
  const perHour = num(f.pricePerHour);
  if (!(max > 0 && perPerson > 0 && perHour > 0)) return null;
  const full = max * perPerson;
  return {
    max,
    perPerson,
    perHour,
    full,
    ok: full >= perHour,
    needed: playersNeeded({ max_players: max, price_per_person: perPerson, price_per_hour: perHour }),
  };
}

export function checkDocuments(f: FormState): string | null {
  if (!/^[A-Z0-9/ -]{5,30}$/.test(f.licenceNumber.trim().toUpperCase())) {
    return 'Licence number: 5 to 30 letters, numbers, "/", "-" or spaces.';
  }
  if (!f.licencePath) return "Upload your trade licence (photo or PDF).";
  if (f.photoPaths.length < 1) return "Add at least 1 photo of the turf.";
  return null;
}

export const STEP_CHECKS = [checkBasics, checkLocation, checkPricing, checkDocuments];

// "DEMO-0007" -> "••••0007"
export function maskLicence(licence: string): string {
  const clean = licence.trim().toUpperCase();
  return clean.length <= 4 ? clean : `••••${clean.slice(-4)}`;
}

// 6 -> "6 AM", 0 -> "12 AM", 24 -> "12 AM (midnight)"
export function formatHour(hour: number): string {
  if (hour === 24) return "12 AM (midnight)";
  const period = hour < 12 ? "AM" : "PM";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12} ${period}`;
}
