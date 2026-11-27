import { randomUUID } from "expo-crypto";

import { readFileBytes } from "@/lib/read-file";
import { supabase } from "@/lib/supabase";

// ---------- Stats card ----------

export type MyStats = {
  games_played: number;
  upcoming: number;
  hours_played: number;
  favourite_turf: string | null;
  favourite_turf_games: number;
  weekly_streak: number;
  per_month: { month: string; games: number }[]; // last 6 months, oldest first
};

// Your own stats only: the database reads who you are from your login.
export async function fetchMyStats(): Promise<MyStats> {
  const { data, error } = await supabase.rpc("get_my_stats");
  if (error) throw new Error(error.message);
  return data as MyStats;
}

// ---------- Who's playing ----------

export type SlotPlayer = { username: string | null; avatar_path: string | null; is_private: boolean };

export async function fetchSlotPlayers(slotId: string): Promise<{ players: SlotPlayer[]; guests: number }> {
  const { data, error } = await supabase.rpc("get_slot_players", { p_slot_id: slotId });
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as (SlotPlayer & { guests: number })[];
  return {
    // A row with neither a username nor "private" only carries the guest count.
    players: rows.filter((r) => r.username !== null || r.is_private),
    guests: rows[0]?.guests ?? 0,
  };
}

// ---------- Profile: avatar, bio, privacy ----------

// Avatar -> public "media" bucket, in your own folder (security rules).
export async function uploadAvatar(
  userId: string,
  file: { uri: string; mimeType?: string | null },
  oldPath: string | null
): Promise<string> {
  const isPng = file.mimeType === "image/png";
  const path = `${userId}/avatar/${randomUUID()}.${isPng ? "png" : "jpg"}`;
  const bytes = await readFileBytes(file.uri);
  if (bytes.byteLength > 5 * 1024 * 1024) throw new Error("That photo is bigger than 5 MB.");

  const { error } = await supabase.storage
    .from("media")
    .upload(path, bytes, { contentType: isPng ? "image/png" : "image/jpeg" });
  if (error) throw new Error(error.message);

  const { error: saveError } = await supabase.from("profiles").update({ avatar_path: path }).eq("id", userId);
  if (saveError) throw new Error(saveError.message);

  if (oldPath) await supabase.storage.from("media").remove([oldPath]); // tidy up the old one
  return path;
}

export async function setShowUsername(userId: string, show: boolean): Promise<void> {
  const { error } = await supabase.from("profiles").update({ is_public: show }).eq("id", userId);
  if (error) throw new Error(error.message);
}
