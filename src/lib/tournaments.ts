// Tournaments: reading, live spot counts, registering, and the owner's
// create / registrations / cancel. Every write is a locked database function
// (021_tournaments.sql); the app never writes the tables directly.

import { randomUUID } from "expo-crypto";
import { useEffect, useId, useRef } from "react";

import { readFileBytes } from "@/lib/read-file";
import { payFor, sendRefundsNow } from "@/lib/payments";
import { supabase } from "@/lib/supabase";
import type { Sport } from "@/lib/turfs";

export type TournamentKind = "practice" | "friendly" | "serious";
export type TournamentUnit = "team" | "player";

export type Tournament = {
  id: string;
  turf_id: string;
  owner_id: string;
  title: string;
  kind: TournamentKind;
  sport: Sport;
  starts_at: string;
  ends_at: string;
  unit: TournamentUnit; // what one spot is: a team or a single player
  total_spots: number;
  spots_taken: number;
  players_per_team: number;
  entry_fee: number; // per spot
  prize: string | null;
  rules: string | null;
  poster_path: string | null;
  status: "open" | "full" | "cancelled";
  turf: { name: string; address: string; lat: number; lng: number; length_m: number; width_m: number };
};

const COLUMNS =
  "id, turf_id, owner_id, title, kind, sport, starts_at, ends_at, unit, total_spots, spots_taken, " +
  "players_per_team, entry_fee, prize, rules, poster_path, status, turf:turfs(name, address, lat, lng, length_m, width_m)";

export const KIND_LABELS: Record<TournamentKind, string> = {
  practice: "Practice",
  friendly: "Friendly",
  serious: "Serious",
};

// One colour per type, so you can tell them apart at a glance.
export const KIND_COLORS: Record<TournamentKind, string> = {
  practice: "#4FC3F7", // sky blue: relaxed
  friendly: "#C6FF00", // the app's lime
  serious: "#FF5C8A", // hot pink: competitive
};

export const spotsLeft = (t: Pick<Tournament, "total_spots" | "spots_taken">) =>
  Math.max(0, t.total_spots - t.spots_taken);

// "Filling fast": 75% or more taken, but not full yet.
export const fillingFast = (t: Tournament) =>
  t.status === "open" && spotsLeft(t) > 0 && t.spots_taken / t.total_spots >= 0.75;

// Upcoming tournaments (not started, not cancelled), soonest first.
// turfId: only that turf's; ownerView: also cancelled ones (the owner's list).
export async function fetchTournaments(opts: { turfId?: string; ownerView?: boolean } = {}): Promise<Tournament[]> {
  let query = supabase
    .from("tournaments")
    .select(COLUMNS)
    .gt("ends_at", new Date().toISOString())
    .order("starts_at");
  if (opts.turfId) query = query.eq("turf_id", opts.turfId);
  if (!opts.ownerView) query = query.neq("status", "cancelled");
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as Tournament[];
}

export async function fetchTournament(id: string): Promise<Tournament | null> {
  const { data, error } = await supabase.from("tournaments").select(COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data as unknown as Tournament | null;
}

export type TournamentEntry = {
  id: string;
  tournament_id: string;
  team_name: string | null;
  players: number;
  amount: number;
  status: "confirmed" | "cancelled";
};

// Your entries (the database only returns your own), keyed by tournament.
export async function fetchMyEntries(): Promise<Map<string, TournamentEntry>> {
  const { data, error } = await supabase
    .from("tournament_entries")
    .select("id, tournament_id, team_name, players, amount, status")
    .eq("status", "confirmed");
  if (error) throw new Error(error.message);
  return new Map(((data ?? []) as TournamentEntry[]).map((e) => [e.tournament_id, e]));
}

export type MyTournamentEntry = TournamentEntry & {
  created_at: string;
  cancel_fee: number; // kept by the organiser if you withdrew (025)
  tournament: Tournament | null;
};

// All your entries (also cancelled ones) with their tournament, for My games.
export async function fetchMyTournamentEntries(): Promise<MyTournamentEntry[]> {
  const { data, error } = await supabase
    .from("tournament_entries")
    .select(`id, tournament_id, team_name, players, amount, status, created_at, cancel_fee, tournament:tournaments(${COLUMNS})`)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as MyTournamentEntry[];
}

export type BoardEntry = { entry_no: number; label: string; is_me: boolean };

// Registered entries in signup order: team names (solo: @username or
// "Private player"). For the bracket and your kit number.
export async function fetchTournamentBoard(id: string): Promise<BoardEntry[]> {
  const { data, error } = await supabase.rpc("get_tournament_board", { p_tournament_id: id });
  if (error) throw new Error(error.message);
  return (data ?? []) as BoardEntry[];
}

// Pay the entry fee with Razorpay (free tournaments skip the payment window);
// the server registers you once the money is confirmed.
export async function registerTournament(id: string, teamName: string | null, players: number, description = "Tournament entry"): Promise<TournamentEntry> {
  const paid = await payFor("register_tournament", { tournament_id: id, team_name: teamName, players }, description);
  const { data, error } = await supabase.from("tournament_entries").select("*").eq("id", paid.entry_id).single();
  if (error) throw new Error(error.message);
  return data as TournamentEntry;
}

// Players can withdraw (full refund) until this long before the start
// (same rule as withdraw_tournament in 024).
export const WITHDRAW_CUTOFF_MS = 24 * 60 * 60 * 1000;

// Gives your spot back and refunds you. Returns the amount refunded.
export async function withdrawTournament(id: string): Promise<number> {
  const { data, error } = await supabase.rpc("withdraw_tournament", { p_tournament_id: id });
  if (error) throw new Error(error.message);
  sendRefundsNow();
  return data as number;
}

// ---------- Owner ----------

export type NewTournament = {
  turfId: string;
  title: string;
  kind: TournamentKind;
  sport: Sport;
  startsAt: string; // ISO, on the hour
  endsAt: string;
  unit: TournamentUnit;
  totalSpots: number;
  playersPerTeam: number;
  entryFee: number;
  prize: string;
  rules: string;
  posterPath: string | null;
};

export async function createTournament(t: NewTournament): Promise<string> {
  const { data, error } = await supabase.rpc("create_tournament", {
    p_turf_id: t.turfId,
    p_title: t.title,
    p_kind: t.kind,
    p_sport: t.sport,
    p_starts_at: t.startsAt,
    p_ends_at: t.endsAt,
    p_unit: t.unit,
    p_total_spots: t.totalSpots,
    p_players_per_team: t.playersPerTeam,
    p_entry_fee: t.entryFee,
    p_prize: t.prize.trim() || null,
    p_rules: t.rules.trim() || null,
    p_poster_path: t.posterPath,
  });
  if (error) throw new Error(error.message);
  return data as string;
}

// Poster -> public "media" bucket, in your own folder: {you}/posters/{random}.jpg
export async function uploadPoster(ownerId: string, photo: { uri: string; mimeType?: string | null }): Promise<string> {
  const type = (photo.mimeType ?? "").toLowerCase();
  const ext = type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg";
  const bytes = await readFileBytes(photo.uri);
  if (bytes.byteLength > 5 * 1024 * 1024) throw new Error("The poster is bigger than 5 MB.");
  const path = `${ownerId}/posters/${randomUUID()}.${ext}`;
  const { error } = await supabase.storage
    .from("media")
    .upload(path, bytes, { contentType: ext === "jpg" ? "image/jpeg" : `image/${ext}` });
  if (error) throw new Error(error.message);
  return path;
}

export async function removePoster(path: string): Promise<void> {
  await supabase.storage.from("media").remove([path]);
}

export async function cancelTournament(id: string): Promise<number> {
  const { data, error } = await supabase.rpc("cancel_tournament", { p_id: id });
  if (error) throw new Error(error.message);
  sendRefundsNow(); // everyone's entry fee goes back
  return data as number;
}

export type Registration = {
  id: string;
  team_name: string | null;
  players: number;
  amount: number;
  status: "confirmed" | "cancelled";
  created_at: string;
  username: string | null;
  full_name: string;
};

// The owner's list (never phone or email).
export async function fetchRegistrations(id: string): Promise<Registration[]> {
  const { data, error } = await supabase.rpc("get_tournament_entries", { p_id: id });
  if (error) throw new Error(error.message);
  return (data ?? []) as Registration[];
}

// ---------- Live spot counts ----------

// Calls onChange with the new numbers whenever a tournament changes
// (someone registers, it fills up, it's cancelled). filter: e.g. "id=eq.<id>",
// or null for every tournament (the Tournaments tab).
export function useLiveTournaments(
  filter: string | null | undefined,
  onChange: (t: Partial<Tournament> & { id: string }) => void
) {
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  });
  // Each screen gets its OWN channel. Same name twice (e.g. the Home strip and
  // the Tournaments tab, both open) would hand back the first, already-subscribed
  // channel, and adding a listener to it throws.
  const instance = useId();

  useEffect(() => {
    if (filter === undefined) return; // not ready yet
    const channel = supabase
      .channel(`tournaments:${filter ?? "all"}:${instance}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "tournaments", ...(filter ? { filter } : {}) },
        (payload) => onChangeRef.current(payload.new as Tournament)
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [filter, instance]);
}
