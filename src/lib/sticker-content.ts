import type { TournamentStickerData } from "@/components/stickers/tournament/tournament-art";
import type { PlayDay } from "@/components/stickers/overlay/play-graph";
import type { TrailStop } from "@/components/stickers/overlay/turf-trail";
import type { OverlayData } from "@/components/stickers/sticker-overlay-svg";
import type { StickerContent } from "@/components/stickers/sticker-svg";
import { SPORT_LABELS } from "@/constants/sports";
import { fetchMyGame, fetchMyGames, type MyGame } from "@/lib/games";
import { skyAt } from "@/lib/sky";
import { fetchMyStats } from "@/lib/stats";
import { formatClock, formatDay, formatTimeRange } from "@/lib/time";
import { fetchMyEntries, fetchTournament, fetchTournamentBoard, KIND_COLORS, KIND_LABELS } from "@/lib/tournaments";

export type StickerKind = "playing" | "played" | "stats" | "tournament";

// "lfg-turf.expo.app" for the footer (the live site, set in .env).
function siteHost(): string {
  const url = process.env.EXPO_PUBLIC_SITE_URL ?? "";
  return url.replace(/^https?:\/\//, "").replace(/\/$/, "") || "LFG";
}

export type StickerData = {
  seed: string; // what the full-story generative art is built from
  content: StickerContent;
  overlay: OverlayData; // what the transparent overlay draws (real data only)
  fileName: string;
  tournament?: TournamentStickerData; // tournament stickers: kit, bracket and lineup (real data)
};

// The bracket's first round: real entries in signup order, open spots after.
// Up to 16 spots are drawn; bigger tournaments show the block of 16 with you.
function bracketLeaves(total: number, board: { entry_no: number; label: string; is_me: boolean }[], myNo: number) {
  const full = 2 ** Math.ceil(Math.log2(Math.max(2, total))); // 6 teams -> an 8-team bracket
  const size = Math.min(full, 16);
  const start = full > 16 ? Math.floor((myNo - 1) / 16) * 16 : 0;
  const leaves = Array.from({ length: size }, (_, i) => {
    const e = board[start + i];
    return e && start + i < total ? { label: e.label, isMe: e.is_me } : { label: null, isMe: false };
  });
  const names: Record<number, string> = { 2: "Final", 4: "Semi-finals", 8: "Quarter-finals", 16: "Round of 16" };
  const roundLabel = full > 16 ? `Round of ${full} · your block of 16` : (names[full] ?? `Round of ${full}`);
  return { leaves, roundLabel };
}

const STARS = { practice: 1, friendly: 2, serious: 3 } as const;

const IST_OFFSET_MS = 5.5 * 3600 * 1000;
const istDayKey = (ms: number) => new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 10);

// Your games that already happened (booked, joined, or joined with a code).
function playedGames(games: MyGame[], now: number): MyGame[] {
  return games
    .filter((g) => g.status === "confirmed" && g.slot && new Date(g.slot.ends_at).getTime() <= now)
    .sort((a, b) => new Date(a.slot!.starts_at).getTime() - new Date(b.slot!.starts_at).getTime());
}

// Turfs in the order you first played at them, with how often.
function buildTrail(played: MyGame[]): TrailStop[] {
  const stops = new Map<string, TrailStop>();
  for (const g of played) {
    const t = g.slot!.turf;
    const stop = stops.get(t.id);
    if (stop) stop.games += 1;
    else stops.set(t.id, { name: t.name, lat: t.lat, lng: t.lng, games: 1 });
  }
  return [...stops.values()];
}

// The last 12 weeks, Monday to Sunday (IST), with games per day.
function buildWeeks(played: MyGame[], now: number): PlayDay[][] {
  const perDay = new Map<string, number>();
  for (const g of played) {
    const key = istDayKey(new Date(g.slot!.starts_at).getTime());
    perDay.set(key, (perDay.get(key) ?? 0) + 1);
  }
  const today = new Date(now + IST_OFFSET_MS); // UTC fields = IST calendar
  const mondayOffset = (today.getUTCDay() + 6) % 7; // 0 = Monday
  const thisMonday = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - mondayOffset);
  const todayKey = today.toISOString().slice(0, 10);

  return Array.from({ length: 12 }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const key = new Date(thisMonday + ((w - 11) * 7 + d) * 86400000).toISOString().slice(0, 10);
      return { key, games: perDay.get(key) ?? 0, isToday: key === todayKey };
    })
  );
}

// Builds the words on the sticker, the seed for its art and the overlay's data.
// id: the booking (game stickers) or the tournament (tournament sticker).
export async function loadStickerData(
  kind: StickerKind,
  id: string | undefined,
  username: string | null | undefined
): Promise<StickerData> {
  const now = Date.now();
  const bookingId = id;

  if (kind === "tournament") {
    const [t, entries] = await Promise.all([id ? fetchTournament(id) : null, fetchMyEntries()]);
    const entry = id ? entries.get(id) : undefined;
    if (!t || !entry) throw new Error("You're not registered for this tournament.");
    const team = entry.team_name;
    const over = new Date(t.ends_at).getTime() <= now;
    const board = await fetchTournamentBoard(t.id);
    const myNo = board.find((b) => b.is_me)?.entry_no ?? 1; // your real signup order
    const name = team ?? `@${username ?? "player"}`;
    const tournament: TournamentStickerData = {
      kit: { seed: entry.id, color: KIND_COLORS[t.kind], sport: t.sport, name, number: myNo },
      bracket: { ...bracketLeaves(t.total_spots, board, myNo), color: KIND_COLORS[t.kind] },
      lineup: {
        seed: entry.id,
        sport: t.sport,
        lengthM: Number(t.turf.length_m),
        widthM: Number(t.turf.width_m),
        players: entry.players,
        teamName: name,
      },
    };
    return {
      seed: `tournament:${entry.id}`,
      fileName: `lfg-${(team ?? username ?? "entry").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${t.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      tournament,
      content: {
        kicker: over ? (team ? "WE COMPETED" : "I COMPETED") : team ? "WE'RE IN" : "I'M IN",
        title: t.title,
        lines: [team ? `Team ${team}` : `@${username ?? "player"}`, `${formatDay(t.starts_at)} · ${t.turf.name}`],
        stats: [
          { value: `#${myNo}`, label: "entry" },
          { value: String(entry.players), label: entry.players === 1 ? "player" : "players" },
          { value: "★".repeat(STARS[t.kind]), label: KIND_LABELS[t.kind] },
        ],
        footer: `${over ? "Played" : "Registered"} on LFG · ${siteHost()}`,
      },
      overlay: {
        type: "tournament",
        tournament,
        facts: `${formatDay(t.starts_at)} · ${t.turf.name} · ${SPORT_LABELS[t.sport]}`,
      },
    };
  }

  if (kind === "stats") {
    const [stats, games] = await Promise.all([fetchMyStats(), fetchMyGames()]);
    const played = playedGames(games, now);
    const trail = buildTrail(played);
    return {
      // Changes as your numbers change, so each new stats sticker is new art.
      seed: `stats:${username}:${stats.games_played}:${stats.weekly_streak}:${stats.hours_played}`,
      fileName: `lfg-${username}-stats`,
      content: {
        kicker: "MY LFG STATS",
        title: `@${username ?? "player"}`,
        lines: [stats.favourite_turf ? `Favourite turf: ${stats.favourite_turf}` : "Looking for game"],
        stats: [
          { value: String(stats.games_played), label: "games" },
          { value: String(Math.round(stats.hours_played)), label: "hours" },
          { value: `${stats.weekly_streak}`, label: "week streak" },
        ],
        footer: `Find me on LFG · ${siteHost()}`,
      },
      overlay: {
        type: "stats",
        trail,
        weeks: buildWeeks(played, now),
        streak: stats.weekly_streak,
        facts: `${trail.length} ${trail.length === 1 ? "turf" : "turfs"} · ${stats.games_played} games · ${stats.weekly_streak}-week streak`,
      },
    };
  }

  const game = bookingId ? await fetchMyGame(bookingId) : null;
  if (!game?.slot) throw new Error("This game isn't available.");
  const slot = game.slot;
  const sports = slot.turf.sports.map((s) => SPORT_LABELS[s]).join(" + ");
  const when = `${formatDay(slot.starts_at)} · ${formatTimeRange(slot.starts_at, slot.ends_at)}`;
  const size = `${Number(slot.turf.length_m)} x ${Number(slot.turf.width_m)} m`;
  const capacity = slot.capacity ?? slot.booked_count;

  // Shared by "I'm playing" and "Game #N": the real sky and the real turf.
  const gameOverlay = (facts: string): OverlayData => ({
    type: "game",
    seed: game.code,
    sky: skyAt(slot.starts_at),
    timeLabel: formatClock(slot.starts_at),
    sport: slot.turf.sports[0],
    lengthM: Number(slot.turf.length_m),
    widthM: Number(slot.turf.width_m),
    players: slot.booked_count,
    capacity: slot.visibility === "open" ? capacity : slot.booked_count, // private: no open spots to show
    facts,
  });

  if (kind === "playing") {
    const spotsLeft = slot.visibility === "open" && slot.capacity ? Math.max(0, slot.capacity - slot.booked_count) : 0;
    return {
      seed: `playing:${game.code}`,
      fileName: `lfg-${game.code}`,
      content: {
        kicker: "I'M PLAYING",
        title: slot.turf.name,
        lines: [when, spotsLeft > 0 ? `${sports} · ${spotsLeft} ${spotsLeft === 1 ? "spot" : "spots"} left` : sports],
        footer: spotsLeft > 0 ? `Join me on LFG · ${siteHost()}` : `Booked on LFG · ${siteHost()}`,
      },
      overlay: gameOverlay(
        `${formatDay(slot.starts_at)} · ${size} · ${spotsLeft > 0 ? `${spotsLeft} spots left` : `${slot.booked_count} playing`}`
      ),
    };
  }

  // "played": which game number this was for you, and your streak now.
  const [games, stats] = await Promise.all([fetchMyGames(), fetchMyStats()]);
  const start = new Date(slot.starts_at).getTime();
  const number = games.filter(
    (g: MyGame) => g.status === "confirmed" && g.slot && new Date(g.slot.starts_at).getTime() <= start
  ).length;

  return {
    seed: `played:${game.code}`,
    fileName: `lfg-game-${number}`,
    content: {
      kicker: `GAME #${number}`,
      title: slot.turf.name,
      lines: [when, sports],
      stats: [
        { value: `${stats.weekly_streak}`, label: "week streak" },
        { value: String(stats.games_played), label: "games" },
        { value: String(Math.round(stats.hours_played)), label: "hours" },
      ],
      footer: `Played on LFG · ${siteHost()}`,
    },
    overlay: gameOverlay(`${formatDay(slot.starts_at)} · ${size} · ${slot.booked_count} played · ${stats.weekly_streak}-week streak`),
  };
}
