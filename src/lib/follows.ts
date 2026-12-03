// Following players and turfs (027 + 030). Writes go through database
// functions; counts and lists come back without names, gender, email or phone.

import { supabase } from "@/lib/supabase";

export async function setFollowPlayer(username: string, follow: boolean): Promise<void> {
  const { error } = await supabase.rpc("set_follow_player", { p_username: username, p_follow: follow });
  if (error) throw new Error(error.message);
}

// Returns the turf's follower count after the change.
export async function setFollowTurf(turfId: string, follow: boolean): Promise<number> {
  const { data, error } = await supabase.rpc("set_follow_turf", { p_turf_id: turfId, p_follow: follow });
  if (error) throw new Error(error.message);
  return data as number;
}

export type TurfFollow = { followers: number; i_follow: boolean; is_own: boolean };

export async function fetchTurfFollow(turfId: string): Promise<TurfFollow> {
  const { data, error } = await supabase.rpc("get_turf_follow", { p_turf_id: turfId });
  if (error) throw new Error(error.message);
  return data as TurfFollow;
}

// Your own counts (players and owners): followers, following (players +
// turfs), and how many turfs you own.
export type FollowCounts = { followers: number; following: number; turfs: number };

export async function fetchMyFollowCounts(): Promise<FollowCounts> {
  const { data, error } = await supabase.rpc("get_my_follow_counts");
  if (error) throw new Error(error.message);
  return data as FollowCounts;
}

export type FollowKind = "followers" | "following";
// One row in a list: a player (ref = username) or a turf (ref = turf id).
export type FollowRow = {
  kind: "player" | "turf" | "owner"; // owner: a turf owner following a player (055)
  ref: string; // username, turf id or owner id
  label: string; // "@arjun_7", "Night Shift Turf" or the owner's name
  avatar_path: string | null; // the player's avatar, or the turf's first photo
  is_private: boolean;
};

// Someone's followers / following. username null = yours (owners have no username).
export async function fetchFollowList(username: string | null, kind: FollowKind): Promise<FollowRow[]> {
  const { data, error } = await supabase.rpc("get_follow_list", { p_username: username, p_kind: kind });
  if (error) throw new Error(error.message);
  return (data ?? []) as FollowRow[];
}
