// Following players and turfs (027_follows.sql). Writes go through database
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

export type TurfFollow = { followers: number; i_follow: boolean };

export async function fetchTurfFollow(turfId: string): Promise<TurfFollow> {
  const { data, error } = await supabase.rpc("get_turf_follow", { p_turf_id: turfId });
  if (error) throw new Error(error.message);
  return data as TurfFollow;
}

export type FollowKind = "followers" | "following";
export type FollowPerson = { username: string; avatar_path: string | null; is_private: boolean };

// A player's followers or following (empty for someone else's private account).
export async function fetchFollowList(username: string, kind: FollowKind): Promise<FollowPerson[]> {
  const { data, error } = await supabase.rpc("get_follow_list", { p_username: username, p_kind: kind });
  if (error) throw new Error(error.message);
  return (data ?? []) as FollowPerson[];
}
