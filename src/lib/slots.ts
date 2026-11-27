import { supabase } from "@/lib/supabase";

export type SkillLevel = "any" | "casual" | "intermediate" | "competitive";

export type Slot = {
  id: string;
  starts_at: string;
  ends_at: string;
  booked_count: number;
  visibility: "open" | "locked" | null; // null = nobody has booked yet
  skill_level: SkillLevel;
};

// Slots of one turf on one IST day, earliest first, skipping ones already started.
export async function fetchSlotsForDay(
  turfId: string,
  dayStartIso: string,
  dayEndIso: string
): Promise<Slot[]> {
  // For today, start from "now" so started slots are left out.
  const nowIso = new Date().toISOString();
  const fromIso = dayStartIso > nowIso ? dayStartIso : nowIso;

  const { data, error } = await supabase
    .from("slots")
    .select("id, starts_at, ends_at, booked_count, visibility, skill_level")
    .eq("turf_id", turfId)
    .gte("starts_at", fromIso)
    .lt("starts_at", dayEndIso)
    .order("starts_at");

  if (error) {
    throw new Error(error.message);
  }
  return data as Slot[];
}

export type SlotStatus =
  | { kind: "available" } // empty: you can book it as host
  | { kind: "open"; spotsLeft: number; skill: SkillLevel } // others can join
  | { kind: "booked" }; // locked or full

// cap = max_players + max_extra_players (see CLAUDE.md pricing).
export function slotStatus(slot: Slot, cap: number): SlotStatus {
  if (slot.visibility === null && slot.booked_count === 0) {
    return { kind: "available" };
  }
  const spotsLeft = cap - slot.booked_count;
  if (slot.visibility === "open" && spotsLeft > 0) {
    return { kind: "open", spotsLeft, skill: slot.skill_level };
  }
  return { kind: "booked" };
}

export const SKILL_LABELS: Record<SkillLevel, string> = {
  any: "Any level",
  casual: "Casual",
  intermediate: "Intermediate",
  competitive: "Competitive",
};
