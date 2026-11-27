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
