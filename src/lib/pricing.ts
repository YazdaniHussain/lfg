// Prices shown before paying. The database (book_slot / join_slot in
// 007_booking_modes.sql) calculates the real amount; these are for display.
//
// Two ways to book a slot:
//   individual: spots x price_per_person   (up to max_players people)
//   group:      price_per_hour for the whole turf, any number of people

export type TurfPrices = {
  max_players: number;
  price_per_person: number;
  price_per_hour: number;
};

export function individualPrice(turf: TurfPrices, spots: number): number {
  return spots * turf.price_per_person;
}

// ---------- Fair booking rules (same as 018_fair_booking.sql) ----------

// Players an individual game needs to go ahead (and to be locked):
// whole-turf price / price per person, rounded UP, never more than max players.
// Rs 1200 / Rs 150 = 8; Rs 1200 / Rs 140 = 8.57 -> 9 (rounding down would earn the owner less).
export function playersNeeded(turf: TurfPrices): number {
  return Math.min(turf.max_players, Math.ceil(turf.price_per_hour / Math.max(1, turf.price_per_person)));
}

// An individual game must have its players this long before it starts.
export const MIN_PLAYERS_CUTOFF_MS = 3 * 60 * 60 * 1000;

// When the "enough players?" check happens for a game starting at startsAt.
export function confirmDeadline(startsAt: string): string {
  return new Date(new Date(startsAt).getTime() - MIN_PLAYERS_CUTOFF_MS).toISOString();
}

// ---------- Cancellation fees (same as 025_cancellation_fees.sql) ----------

// Bookings: free until 6 hours before the game; after that 15% stays with the turf.
export const LATE_CANCEL_WINDOW_MS = 6 * 60 * 60 * 1000;
export const LATE_CANCEL_PERCENT = 15;
// Tournament withdrawal: 20% stays with the organiser, whenever you withdraw.
export const WITHDRAW_FEE_PERCENT = 20;

// amount x percent / 100, rounded to whole rupees. Whole-number maths first
// (150 x 15 = 2250, / 100 = 22.5 -> 23), because 150 x 0.15 in JavaScript is
// 22.4999..., which could round differently from the database.
const percentOf = (amount: number, percent: number) => Math.round((amount * percent) / 100);

// The fee if you cancel this booking now (same as booking_cancel_fee in the database).
export function bookingCancelFee(amount: number, startsAt: string, now = Date.now()): number {
  return new Date(startsAt).getTime() - now < LATE_CANCEL_WINDOW_MS ? percentOf(amount, LATE_CANCEL_PERCENT) : 0;
}

export function withdrawFee(amount: number): number {
  return percentOf(amount, WITHDRAW_FEE_PERCENT);
}

// Indian digit grouping: 1260 -> "₹1,260", 125000 -> "₹1,25,000".
export function formatRupees(amount: number): string {
  const digits = String(Math.round(amount));
  if (digits.length <= 3) return `₹${digits}`;
  const lastThree = digits.slice(-3);
  const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `₹${rest},${lastThree}`;
}

// "Free" or "₹50 each"
export function formatJoinPrice(price: number | null): string {
  return !price ? "Free" : `${formatRupees(price)} each`;
}
