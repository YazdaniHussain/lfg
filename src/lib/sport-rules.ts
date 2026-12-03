// Rules per sport on a turf (063): how many can play at once and the price
// per person, set by the owner for each sport. The whole-turf price per hour
// stays one number per turf. The database checks all of this again.

import type { TurfPrices } from "@/lib/pricing";
import { supabase } from "@/lib/supabase";
import type { Sport } from "@/lib/turfs";

// The owner decides how many play at once (the size of the turf, their own
// wish). Only a safety range, the same for every sport (and in the database).
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 60;

// What most people play: only a hint next to the box, never a limit.
export const SPORT_USUAL: Record<Sport, string> = {
  badminton: "2 singles · 4 doubles",
  tennis: "2 singles · 4 doubles",
  pickleball: "2 singles · 4 doubles",
  basketball: "10 (5 v 5)",
  volleyball: "12 (6 v 6)",
  kabaddi: "14 (7 v 7)",
  football: "10 (5-a-side) · 14 (7-a-side)",
  cricket: "12-16 box cricket",
  hockey: "12-22",
};

export type SportRule = { sport: Sport; max_players: number; price_per_person: number };

// For turfs fetched with their rules: `turf_sports(sport, max_players, price_per_person)`.
export const TURF_SPORTS_COLUMNS = "turf_sports(sport, max_players, price_per_person)";
type WithRules = TurfPrices & { turf_sports?: SportRule[] | null };

// The rule for one sport on this turf (no saved rule yet: the turf's own
// numbers, the same as the database does).
export function ruleFor(turf: WithRules, sport: Sport): SportRule {
  const saved = turf.turf_sports?.find((r) => r.sport === sport);
  if (saved) return saved;
  return { sport, max_players: turf.max_players, price_per_person: turf.price_per_person };
}

// The turf as that sport sees it: its limit and price per person in place of
// the turf's, so every price / "players needed" sum works unchanged.
export function withSport<T extends WithRules>(turf: T, sport: Sport | null | undefined): T {
  if (!sport) return turf;
  const r = ruleFor(turf, sport);
  return { ...turf, max_players: r.max_players, price_per_person: r.price_per_person };
}

// Owners: save the rules for every sport (and check them against this hourly price).
export async function saveTurfSports(turfId: string, rules: SportRule[], pricePerHour: number) {
  const { error } = await supabase.rpc("set_turf_sports", { p_turf_id: turfId, p_rules: rules, p_price_per_hour: pricePerHour });
  if (error) throw new Error(error.message);
}

export async function fetchTurfSports(turfId: string): Promise<SportRule[]> {
  const { data, error } = await supabase.from("turf_sports").select("sport, max_players, price_per_person").eq("turf_id", turfId);
  if (error) throw new Error(error.message);
  return (data ?? []) as SportRule[];
}

// ---------- Owner forms (listing + Edit turf) ----------

// What the players box starts with for a new sport (the owner changes it freely).
export const SPORT_DEFAULT_PLAYERS: Record<Sport, number> = {
  badminton: 4,
  tennis: 4,
  pickleball: 4,
  basketball: 10,
  volleyball: 12,
  kabaddi: 14,
  football: 14,
  cricket: 16,
  hockey: 14,
};

// One sport's row while typing (both are text until they're numbers).
export type RuleDraft = { max: string; pp: string };
export type RuleDrafts = Partial<Record<Sport, RuleDraft>>;

export const draftFor = (drafts: RuleDrafts, sport: Sport): RuleDraft =>
  drafts[sport] ?? { max: String(SPORT_DEFAULT_PLAYERS[sport]), pp: "" };

// Is this row fine? (same checks as set_turf_sports)
export function draftProblem(d: RuleDraft, pricePerHour: number): string | null {
  const pp = Number(d.pp);
  const max = Number(d.max);
  if (d.max.trim() === "" || !Number.isInteger(max) || max < MIN_PLAYERS || max > MAX_PLAYERS) {
    return `Players at once: ${MIN_PLAYERS} to ${MAX_PLAYERS}.`;
  }
  if (d.pp.trim() === "" || !Number.isInteger(pp) || pp < 1 || pp > 5000) return "Price per person: ₹1 to ₹5,000.";
  if (pricePerHour > 0 && max * pp < pricePerHour) {
    return `${max} × ₹${pp} = ₹${max * pp}, less than the whole-turf ₹${pricePerHour}. Needs ₹${Math.ceil(pricePerHour / max)}+ per person.`;
  }
  return null;
}

// The rows ready to save, or the first problem.
export function draftsToRules(sports: Sport[], drafts: RuleDrafts, pricePerHour: number): { rules: SportRule[] } | { error: string } {
  for (const s of sports) {
    const problem = draftProblem(draftFor(drafts, s), pricePerHour);
    if (problem) return { error: `${s[0].toUpperCase()}${s.slice(1)}: ${problem}` };
  }
  return {
    rules: sports.map((s) => ({
      sport: s,
      max_players: Number(draftFor(drafts, s).max),
      price_per_person: Number(draftFor(drafts, s).pp),
    })),
  };
}

// The turf's own numbers (older screens): the largest limit and the lowest price.
export function turfLevelFrom(rules: SportRule[]) {
  return { maxPlayers: Math.max(...rules.map((r) => r.max_players)), pricePerPerson: Math.min(...rules.map((r) => r.price_per_person)) };
}
