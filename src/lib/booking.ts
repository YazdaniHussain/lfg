import type { SkillLevel } from "@/lib/slots";
import { supabase } from "@/lib/supabase";
import type { TurfPricing } from "@/lib/pricing";

export type GenderRule = "all" | "men" | "women";
export type Visibility = "open" | "locked";

export type SlotForBooking = {
  id: string;
  starts_at: string;
  ends_at: string;
  booked_count: number;
  host_id: string | null;
  turf: TurfPricing & { id: string; name: string };
};

// The slot plus its turf's name and prices (one request, using a join).
export async function fetchSlotForBooking(slotId: string): Promise<SlotForBooking | null> {
  const { data, error } = await supabase
    .from("slots")
    .select(
      "id, starts_at, ends_at, booked_count, host_id, " +
        "turf:turfs(id, name, max_players, price_per_person, extra_player_price, max_extra_players)"
    )
    .eq("id", slotId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data as unknown as SlotForBooking | null;
}

export type Booking = {
  id: string;
  slot_id: string;
  spots: number;
  amount: number;
};

// Calls the database function. All the real checks (is it free? fits the cap?)
// and the price happen there, inside a locked transaction.
export async function bookSlot(params: {
  slotId: string;
  spots: number;
  visibility: Visibility;
  genderRule: GenderRule;
  skillLevel: SkillLevel;
}): Promise<Booking> {
  const { data, error } = await supabase.rpc("book_slot", {
    p_slot_id: params.slotId,
    p_spots: params.spots,
    p_visibility: params.visibility,
    p_gender_rule: params.genderRule,
    p_skill_level: params.skillLevel,
  });
  // error.message is the text from "raise exception" in the SQL, e.g.
  // "Sorry, someone just booked this slot."
  if (error) throw new Error(error.message);
  return data as Booking;
}
