// "Find a game": every slot of a sport at a chosen day / hour, across all
// turfs, with what YOUR group (n players) can do there. One query; the
// database's rules still decide what you may see (gender rule, active turfs).

import { distanceKm } from "@/lib/distance";
import { getUserLocation } from "@/lib/location";
import { MIN_PLAYERS_CUTOFF_MS, playersNeeded } from "@/lib/pricing";
import { averageRating } from "@/lib/reviews";
import { canSeeSlot, SLOT_COLUMNS, slotStatus, type Slot } from "@/lib/slots";
import { SPORT_LABELS } from "@/constants/sports";
import { TURF_SPORTS_COLUMNS, withSport } from "@/lib/sport-rules";
import { supabase } from "@/lib/supabase";
import type { Sport, TurfListItem } from "@/lib/turfs";

export type FindTurf = TurfListItem & { status: string };

export type FindResult = {
  slot: Slot;
  turf: FindTurf;
  km: number;
  rating: number | null;
  action: "book" | "join" | "none"; // what tapping it does
  fits: boolean; // room for your whole group
  spotsOpen: number; // spots others can still take (a free slot: the turf's max players)
  perPerson: number; // what one person pays here (0 = free)
  note: string; // "Available · ₹150/person or ₹1,200 whole turf", "5 of 14 spots left", "Full"...
  slotIds: string[]; // the hour(s) this result books: one, or 2-3 back to back
  endsAt: string; // end of the last hour
};

export type FindSort = "nearest" | "perPerson" | "wholeTurf" | "rating" | "spots";

const TURF_COLUMNS = `id, name, sports, is_outdoor, lat, lng, length_m, width_m, max_players, price_per_person, price_per_hour, rating_sum, rating_count, status, ${TURF_SPORTS_COLUMNS}`;

export async function findSlots(params: {
  sport: Sport;
  fromIso: string; // the day's start, or the chosen hour
  toIso: string;
  players: number;
  hours: number; // 1, 2 or 3 hours in a row
  gender: string | null | undefined;
  userId: string | null | undefined;
}): Promise<{ results: FindResult[]; usingFallback: boolean }> {
  const nowIso = new Date().toISOString();
  // For 2-3 hours, also fetch the hours right after the window (a game that
  // starts at its last hour runs past it).
  const fetchTo = new Date(new Date(params.toIso).getTime() + (params.hours - 1) * HOUR_MS).toISOString();
  const [location, query] = await Promise.all([
    getUserLocation(),
    supabase
      .from("slots")
      .select(`${SLOT_COLUMNS}, turf:turfs!inner(${TURF_COLUMNS})`)
      .eq("turf.status", "active")
      .contains("turf.sports", [params.sport])
      .gte("starts_at", params.fromIso > nowIso ? params.fromIso : nowIso)
      .lt("starts_at", fetchTo)
      .order("starts_at")
      .limit(400),
  ]);
  if (query.error) throw new Error(query.error.message);

  const now = Date.now();
  // 063: each turf "as this sport sees it" (its own player limit and price per person)
  const rows = ((query.data ?? []) as unknown as (Slot & { turf: FindTurf })[]).map((r) => ({
    ...r,
    turf: withSport(r.turf, params.sport),
  }));
  const visible = rows.filter((row) => canSeeSlot(row, params.gender, params.userId));
  const km = (t: FindTurf) => distanceKm(location.lat, location.lng, t.lat, t.lng);

  if (params.hours === 1) {
    return {
      results: visible.map((row) => describe(row, params.players, now, km(row.turf), params.sport)),
      usingFallback: location.isFallback,
    };
  }
  return {
    results: ranges(visible, params.hours, params.players, params.toIso, km),
    usingFallback: location.isFallback,
  };
}

const HOUR_MS = 3600 * 1000;

// 2-3 hours in a row: every start time (inside the searched window) where
// this many back-to-back hours are all free at one turf. Booked as the whole
// turf (one group); others can still be let in.
function ranges(
  rows: (Slot & { turf: FindTurf })[],
  hours: number,
  n: number,
  windowEndIso: string,
  km: (t: FindTurf) => number
): FindResult[] {
  const free = (s: Slot) => s.mode === null && !s.closed && !s.tournament_id;
  const byTurf = new Map<string, (Slot & { turf: FindTurf })[]>();
  for (const row of rows) byTurf.set(row.turf.id, [...(byTurf.get(row.turf.id) ?? []), row]);

  const results: FindResult[] = [];
  for (const list of byTurf.values()) {
    list.sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    for (let i = 0; i + hours <= list.length; i++) {
      const run = list.slice(i, i + hours);
      if (run[0].starts_at >= windowEndIso) break; // starts after the searched time
      const backToBack = run.every((s, k) => k === 0 || new Date(s.starts_at).getTime() === new Date(run[k - 1].ends_at).getTime());
      if (!backToBack || !run.every(free)) continue;

      const { turf, ...slot } = run[0];
      const total = turf.price_per_hour * hours;
      results.push({
        slot,
        turf,
        km: km(turf),
        rating: averageRating(turf.rating_sum, turf.rating_count),
        action: "book",
        fits: n <= turf.max_players, // 063: the sport's limit
        spotsOpen: turf.max_players,
        perPerson: Math.ceil(total / Math.max(1, n)), // the whole turf split between your group
        note: `Free for ${hours} hours · whole turf ₹${total.toLocaleString("en-IN")} (${hours} × ₹${turf.price_per_hour.toLocaleString("en-IN")})`,
        slotIds: run.map((s) => s.id),
        endsAt: run[run.length - 1].ends_at,
      });
    }
  }
  return results;
}

// What your group of n can do in this slot, in words and numbers.
function describe(row: Slot & { turf: FindTurf }, n: number, now: number, km: number, sport: Sport): FindResult {
  const { turf, ...slot } = row; // the slot's own fields, and its turf
  const base = {
    slot,
    turf,
    km,
    rating: averageRating(turf.rating_sum, turf.rating_count),
    slotIds: [slot.id],
    endsAt: slot.ends_at,
  };
  const status = slotStatus(slot);
  // 063: an hour already booked for another sport isn't a game of this one
  if (slot.sport && slot.mode && slot.sport !== sport) {
    return { ...base, action: "none", fits: false, spotsOpen: 0, perPerson: 0, note: `Booked for ${SPORT_LABELS[slot.sport]}` };
  }
  const rupees = (x: number) => `₹${x.toLocaleString("en-IN")}`;

  switch (status.kind) {
    case "available": {
      // Individual needs the players-needed rule when it starts in under 3 hours.
      const soon = new Date(slot.starts_at).getTime() - now < MIN_PLAYERS_CUTOFF_MS;
      const soloOk = n <= turf.max_players && (!soon || n >= playersNeeded(turf));
      return {
        ...base,
        action: "book",
        fits: n <= turf.max_players, // 063: at most the sport's limit at once
        spotsOpen: turf.max_players,
        perPerson: turf.price_per_person,
        note:
          n > turf.max_players
            ? `Up to ${turf.max_players} players here for ${SPORT_LABELS[sport].toLowerCase()}`
            : soloOk
              ? `Available · ${rupees(turf.price_per_person)}/person or ${rupees(turf.price_per_hour)} whole turf`
              : `Available · whole turf ${rupees(turf.price_per_hour)}`,
      };
    }
    case "individual":
    case "groupOpen": {
      const left = status.spotsLeft;
      const price = status.kind === "individual" ? status.price : status.joinPrice;
      return {
        ...base,
        action: "join",
        fits: left >= n,
        spotsOpen: left,
        perPerson: price,
        note: `${status.kind === "individual" ? "Game on" : "Group game"} · ${left} ${left === 1 ? "spot" : "spots"} left · ${price === 0 ? "free" : `${rupees(price)} each`}`,
      };
    }
    default: {
      const word =
        status.kind === "closed"
          ? "Closed"
          : status.kind === "tournament"
            ? "Tournament"
            : status.kind === "private"
              ? "Private game"
              : "Full";
      return { ...base, action: "none", fits: false, spotsOpen: 0, perPerson: 0, note: word };
    }
  }
}

// Bookable / joinable slots that fit your group first (sorted), then the rest.
export function sortResults(list: FindResult[], sort: FindSort): FindResult[] {
  const key = (r: FindResult): number => {
    switch (sort) {
      case "perPerson":
        return r.perPerson;
      case "wholeTurf":
        return r.action === "book" ? r.turf.price_per_hour : Number.MAX_SAFE_INTEGER; // only free slots can be taken whole
      case "rating":
        return -(r.rating ?? 0);
      case "spots":
        return -r.spotsOpen;
      default:
        return r.km;
    }
  };
  const rank = (r: FindResult) => (r.action !== "none" && r.fits ? 0 : r.action !== "none" ? 1 : 2);
  return [...list].sort(
    (a, b) => rank(a) - rank(b) || key(a) - key(b) || new Date(a.slot.starts_at).getTime() - new Date(b.slot.starts_at).getTime()
  );
}
