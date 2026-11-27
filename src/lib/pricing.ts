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
