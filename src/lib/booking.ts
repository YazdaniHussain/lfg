import type { TurfPrices } from "@/lib/pricing";
import { SLOT_COLUMNS, type BookingMode, type GenderRule, type Slot } from "@/lib/slots";
import { supabase } from "@/lib/supabase";
import type { Sport } from "@/lib/turfs";

export type { BookingMode, GenderRule };

// A slot together with its turf's name, sports and prices.
export type SlotForBooking = Slot & {
  turf: TurfPrices & { id: string; name: string; sports: Sport[] };
};

// One request: the slot plus its turf (a join through slots.turf_id).
// Returns null if the slot doesn't exist or you're not allowed to see it.
export async function fetchSlotForBooking(slotId: string): Promise<SlotForBooking | null> {
  const { data, error } = await supabase
    .from("slots")
    .select(
      `${SLOT_COLUMNS}, turf:turfs(id, name, sports, max_players, price_per_person, price_per_hour)`
    )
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

// First booking of a slot. All real checks (is it free? limits?) and the price
// happen in the database function, inside a locked transaction.
export async function bookSlot(params: {
  slotId: string;
  mode: BookingMode;
  players: number; // individual: spots you buy; group: people in your group
  genderRule: GenderRule;
  openSpots: number; // group only: spots others can join (0 = private)
  joinPrice: number; // group only: what each joiner pays (0 = free)
}): Promise<Booking> {
  const { data, error } = await supabase.rpc("book_slot", {
    p_slot_id: params.slotId,
    p_mode: params.mode,
    p_players: params.players,
    p_gender_rule: params.genderRule,
    p_open_spots: params.openSpots,
    p_join_price: params.joinPrice,
  });
  // error.message is the text from "raise exception" in the SQL, e.g.
  // "Sorry, someone just booked this slot."
  if (error) throw new Error(error.message);
  return data as Booking;
}

// Whole turf for 2-3 hours in a row (028): all hours or none, one booking
// (code + pass) per hour.
export async function bookSlots(params: {
  slotIds: string[];
  players: number;
  genderRule: GenderRule;
  openSpots: number; // 0 = private
  joinPrice: number;
}): Promise<Booking[]> {
  const { data, error } = await supabase.rpc("book_slots", {
    p_slot_ids: params.slotIds,
    p_players: params.players,
    p_gender_rule: params.genderRule,
    p_open_spots: params.openSpots,
    p_join_price: params.joinPrice,
  });
  if (error) throw new Error(error.message);
  return (data ?? []) as Booking[];
}

// The host of an individual game makes it private (locked) or opens it again.
// The database only allows locking once the game has the players needed.
export async function setSlotLock(slotId: string, locked: boolean): Promise<void> {
  const { error } = await supabase.rpc("set_slot_lock", { p_slot_id: slotId, p_locked: locked });
  if (error) throw new Error(error.message);
}

// Buying spots in an open slot (individual spots, or an open group game).
export async function joinSlot(slotId: string, spots: number): Promise<Booking> {
  const { data, error } = await supabase.rpc("join_slot", { p_slot_id: slotId, p_spots: spots });
  if (error) throw new Error(error.message);
  return data as Booking;
}

// Have I already got a confirmed booking in this slot? (Bookings are private:
// the database only returns your own.)
export async function hasMyBooking(slotId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from("bookings")
    .select("id")
    .eq("slot_id", slotId)
    .eq("status", "confirmed")
    .limit(1);
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}
