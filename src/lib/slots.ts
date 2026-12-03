import { supabase } from "@/lib/supabase";
import type { Sport } from "@/lib/turfs";

export type GenderRule = "all" | "men" | "women";
export type BookingMode = "individual" | "group";

export type Slot = {
  id: string;
  starts_at: string;
  ends_at: string;
  mode: BookingMode | null; // null = nobody has booked yet
  booked_count: number; // players in the slot so far
  capacity: number | null; // most players allowed (set when first booked)
  join_price: number | null; // what each joiner pays (0 = free); null if nobody can join
  visibility: "open" | "locked" | null; // open = others can join
  gender_rule: GenderRule;
  host_id: string | null; // the first booker
  closed: boolean; // the owner closed the turf at this time (020)
  tournament_id: string | null; // reserved for a tournament (021)
  sport: Sport | null; // 063: the sport this hour was booked for (set by the first booking)
};

export const SLOT_COLUMNS =
  "id, starts_at, ends_at, mode, booked_count, capacity, join_price, visibility, gender_rule, host_id, closed, tournament_id, sport";

// Slots of one turf on one IST day, earliest first, skipping ones already started.
export async function fetchSlotsForDay(turfId: string, dayStartIso: string, dayEndIso: string): Promise<Slot[]> {
  // For today, start from "now" so started slots are left out.
  const nowIso = new Date().toISOString();
  const fromIso = dayStartIso > nowIso ? dayStartIso : nowIso;

  const { data, error } = await supabase
    .from("slots")
    .select(SLOT_COLUMNS)
    .eq("turf_id", turfId)
    .gte("starts_at", fromIso)
    .lt("starts_at", dayEndIso)
    .order("starts_at");

  if (error) {
    throw new Error(error.message);
  }
  return data as Slot[];
}

// Which of these slots am I in (playing in a spot, or paid for spots)?
// Spots are private: the database only returns ones that are yours.
export async function fetchMySlotIds(slotIds: string[]): Promise<Set<string>> {
  if (slotIds.length === 0) return new Set();
  const { data, error } = await supabase.from("spots").select("slot_id").in("slot_id", slotIds).eq("status", "active");
  if (error) throw new Error(error.message);
  return new Set((data ?? []).map((row) => row.slot_id as string));
}

// Same rule as the database policy on slots (006_join_slot.sql), so the screen
// matches what the database allows: men-only for men, women-only for women,
// "other" and logged-out users see Everyone slots only. Hosts always see their own.
export function canSeeSlot(
  slot: Pick<Slot, "gender_rule" | "host_id">,
  gender: string | null | undefined,
  userId: string | null | undefined
): boolean {
  if (slot.gender_rule === "all") return true;
  if (userId && slot.host_id === userId) return true;
  if (slot.gender_rule === "men") return gender === "male";
  return gender === "female";
}

export type SlotStatus =
  | { kind: "tournament"; tournamentId: string } // reserved for a tournament
  | { kind: "closed" } // the owner closed the turf at this time
  | { kind: "available" } // nobody booked: book a spot or the whole turf
  | { kind: "individual"; spotsLeft: number; capacity: number; price: number } // spots on sale
  | { kind: "groupOpen"; spotsLeft: number; joinPrice: number } // group game with room for others
  | { kind: "private"; playing: number; mode: BookingMode } // locked: whole-turf group, or a full-enough individual game
  | { kind: "full"; playing: number; mode: BookingMode }; // no spots left

export function slotStatus(slot: Slot): SlotStatus {
  if (slot.tournament_id) {
    return { kind: "tournament", tournamentId: slot.tournament_id };
  }
  if (slot.mode === null) {
    return slot.closed ? { kind: "closed" } : { kind: "available" };
  }
  if (slot.visibility === "locked") {
    return { kind: "private", playing: slot.booked_count, mode: slot.mode };
  }
  const capacity = slot.capacity ?? slot.booked_count;
  const spotsLeft = Math.max(0, capacity - slot.booked_count);
  if (spotsLeft === 0) {
    return { kind: "full", playing: slot.booked_count, mode: slot.mode };
  }
  if (slot.mode === "individual") {
    return { kind: "individual", spotsLeft, capacity, price: slot.join_price ?? 0 };
  }
  return { kind: "groupOpen", spotsLeft, joinPrice: slot.join_price ?? 0 };
}

export const GENDER_RULE_LABELS: Record<GenderRule, string> = {
  all: "Everyone",
  men: "Men only",
  women: "Women only",
};

// IST days (keys like "2026-11-29") on which EVERY hour of this turf is closed
// by the owner, for the "Closed" label on the date chips. One request.
export async function fetchClosedDays(turfId: string, fromIso: string, toIso: string): Promise<Set<string>> {
  const { data, error } = await supabase
    .from("slots")
    .select("starts_at, closed")
    .eq("turf_id", turfId)
    .gte("starts_at", fromIso)
    .lt("starts_at", toIso);
  if (error) throw new Error(error.message);

  const IST_MS = 5.5 * 3600 * 1000;
  const days = new Map<string, boolean>(); // day -> all closed so far?
  for (const row of data ?? []) {
    const key = new Date(new Date(row.starts_at).getTime() + IST_MS).toISOString().slice(0, 10);
    days.set(key, (days.get(key) ?? true) && row.closed);
  }
  return new Set([...days].filter(([, allClosed]) => allClosed).map(([key]) => key));
}
