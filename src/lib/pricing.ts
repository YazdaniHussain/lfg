// The same price rule as book_slot in 005_book_slot.sql, so the app can show
// the price BEFORE paying. The database still calculates the real amount;
// the app's number is only for display.

export type TurfPricing = {
  max_players: number;
  price_per_person: number;
  extra_player_price: number;
  max_extra_players: number;
};

export type PriceBreakdown = {
  normalSpots: number; // spots charged at price_per_person
  extraSpots: number; // spots charged at extra_player_price
  total: number;
};

// Most players a slot can hold.
export function capacity(turf: TurfPricing): number {
  return turf.max_players + turf.max_extra_players;
}

// Price of `count` spots starting at spot number `firstSpotNo`.
// Spots 1..max_players cost price_per_person; later spots cost extra_player_price.
// The host always starts at spot 1; joiners (Step 5) start after the booked spots.
export function priceForSpots(turf: TurfPricing, count: number, firstSpotNo = 1): PriceBreakdown {
  const lastSpotNo = firstSpotNo + count - 1;
  const normalSpots = Math.max(0, Math.min(lastSpotNo, turf.max_players) - firstSpotNo + 1);
  const extraSpots = count - normalSpots;
  const total = normalSpots * turf.price_per_person + extraSpots * turf.extra_player_price;
  return { normalSpots, extraSpots, total };
}

// Indian digit grouping: 1260 -> "₹1,260", 125000 -> "₹1,25,000".
export function formatRupees(amount: number): string {
  const digits = String(Math.round(amount));
  if (digits.length <= 3) return `₹${digits}`;
  const lastThree = digits.slice(-3);
  const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `₹${rest},${lastThree}`;
}
