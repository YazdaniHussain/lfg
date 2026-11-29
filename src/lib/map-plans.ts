// "Where you're going": your upcoming bookings and tournament entries, one
// per turf (the soonest), so the Home map can highlight those turfs.
// Reads only your own rows (RLS), using the same queries as My games.

import { fetchMyGames, groupOf } from "@/lib/games";
import { fetchMyTournamentEntries } from "@/lib/tournaments";
import type { Sport } from "@/lib/turfs";

export type MapPlan = {
  kind: "booking" | "tournament";
  turfId: string;
  sport: Sport;
  startsAt: string;
  title: string; // tournament title, or the turf name for a booking
  link: string; // the pass, or the tournament page
};

export async function fetchMyMapPlans(): Promise<Map<string, MapPlan>> {
  const [games, entries] = await Promise.all([fetchMyGames(), fetchMyTournamentEntries()]);
  const now = Date.now();
  const plans: MapPlan[] = [];

  for (const g of games) {
    if (!g.slot || groupOf(g, now) !== "upcoming") continue;
    plans.push({
      kind: "booking",
      turfId: g.slot.turf.id,
      // A booking doesn't record a sport: use the turf's (first) sport.
      sport: g.slot.turf.sports[0],
      startsAt: g.slot.starts_at,
      title: g.slot.turf.name,
      link: `/pass/${g.id}`,
    });
  }
  for (const e of entries) {
    const t = e.tournament;
    if (e.status !== "confirmed" || !t || t.status === "cancelled") continue;
    if (new Date(t.ends_at).getTime() < now) continue;
    plans.push({
      kind: "tournament",
      turfId: t.turf_id,
      sport: t.sport,
      startsAt: t.starts_at,
      title: t.title,
      link: `/tournament/${t.id}`,
    });
  }

  // Soonest first; each turf keeps only its soonest plan.
  plans.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const byTurf = new Map<string, MapPlan>();
  for (const p of plans) if (!byTurf.has(p.turfId)) byTurf.set(p.turfId, p);
  return byTurf;
}
