import type { TurfPrices } from "@/lib/pricing";
import { SLOT_COLUMNS, type BookingMode, type GenderRule, type Slot } from "@/lib/slots";
import { payFor } from "@/lib/payments";
import { supabase } from "@/lib/supabase";
import type { Sport } from "@/lib/turfs";
import { TURF_SPORTS_COLUMNS, type SportRule } from "@/lib/sport-rules";

export type { BookingMode, GenderRule };

// A slot together with its turf's name, sports and prices.
export type SlotForBooking = Slot & {
  turf: TurfPrices & { id: string; name: string; sports: Sport[]; turf_sports: SportRule[] | null };
};

// One request: the slot plus its turf (a join through slots.turf_id).
// Returns null if the slot doesn't exist or you're not allowed to see it.
export async function fetchSlotForBooking(slotId: string): Promise<SlotForBooking | null> {
  const { data, error } = await supabase
    .from("slots")
    .select(`${SLOT_COLUMNS}, turf:turfs(id, name, sports, max_players, price_per_person, price_per_hour, ${TURF_SPORTS_COLUMNS})`)
    .eq("id", slotId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data as unknown as SlotForBooking | null;
}

export type Booking = {
  id: string;
  slot_id: string;
  code: string; // e.g. "LFG-7Q2K9C": show it at the turf, like a movie ticket
  spots: number; // players in this booking
  amount: number;
  role: "host" | "joiner";
};

// Bookings made by a payment, in the order the server created them.
async function bookingsByIds(ids: string[]): Promise<Booking[]> {
  const { data, error } = await supabase.from("bookings").select("id, slot_id, code, spots, amount, role").in("id", ids);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as Booking[];
  return ids.map((id) => rows.find((r) => r.id === id)).filter((r): r is Booking => !!r);
}

// First booking of a slot: pay with Razorpay, then the server books it. All
// real checks and the price happen in the database (the same locked
// function as before), never in the app.
export async function bookSlot(
  params: {
    slotId: string;
    mode: BookingMode;
    players: number; // individual: spots you buy; group: people in your group
    genderRule: GenderRule;
    openSpots: number; // group only: spots others can join (0 = private)
    joinPrice: number; // group only: what each joiner pays (0 = free)
    sport: Sport; // 063: which sport this hour is for
  },
  description = "Turf booking"
): Promise<Booking> {
  const paid = await payFor(
    "book_slot",
    {
      slot_id: params.slotId,
      mode: params.mode,
      players: params.players,
      gender_rule: params.genderRule,
      open_spots: params.openSpots,
      join_price: params.joinPrice,
      sport: params.sport,
    },
    description
  );
  const [booking] = await bookingsByIds(paid.booking_ids);
  return booking;
}

// Whole turf for 2-3 hours in a row (028): all hours or none, one booking
// (code + pass) per hour, one payment.
export async function bookSlots(
  params: {
    slotIds: string[];
    players: number;
    genderRule: GenderRule;
    openSpots: number; // 0 = private
    joinPrice: number;
    sport: Sport; // 063
  },
  description = "Turf booking"
): Promise<Booking[]> {
  const paid = await payFor(
    "book_slots",
    {
      slot_ids: params.slotIds,
      players: params.players,
      gender_rule: params.genderRule,
      open_spots: params.openSpots,
      join_price: params.joinPrice,
      sport: params.sport,
    },
    description
  );
  return bookingsByIds(paid.booking_ids);
}

// The host of an individual game makes it private (locked) or opens it again.
// The database only allows locking once the game has the players needed.
export async function setSlotLock(slotId: string, locked: boolean): Promise<void> {
  const { error } = await supabase.rpc("set_slot_lock", { p_slot_id: slotId, p_locked: locked });
  if (error) throw new Error(error.message);
}

// Buying spots in an open slot (individual spots, or an open group game).
// Free open games (Rs 0) are booked without a payment window.
export async function joinSlot(slotId: string, spots: number, description = "Joining a game"): Promise<Booking> {
  const paid = await payFor("join_slot", { slot_id: slotId, spots }, description);
  const [booking] = await bookingsByIds(paid.booking_ids);
  return booking;
}

// Have I already got a confirmed booking in this slot? (Bookings are private:
// the database only returns your own.)
export async function hasMyBooking(slotId: string): Promise<boolean> {
  const { data, error } = await supabase.from("bookings").select("id").eq("slot_id", slotId).eq("status", "confirmed").limit(1);
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}
