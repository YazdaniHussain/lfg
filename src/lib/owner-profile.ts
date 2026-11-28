// A turf owner's public profile (031_owner_profile.sql). Never phone or email.

import { supabase } from "@/lib/supabase";
import type { Sport } from "@/lib/turfs";

export type OwnerProfile = {
  id: string;
  name: string;
  avatar_path: string | null;
  bio: string | null;
  member_since: string; // "Nov 2026"
  is_me: boolean;
  followers: number; // people following any of their turfs
  games_hosted: number; // past games at their turfs that had players
  players_hosted: number; // players who came to those games
  turfs: { id: string; name: string; sports: Sport[]; photo_path: string | null; rating_sum: number; rating_count: number }[];
};

export async function fetchOwnerProfile(ownerId: string): Promise<OwnerProfile | null> {
  const { data, error } = await supabase.rpc("get_owner_profile", { p_owner_id: ownerId });
  if (error) throw new Error(error.message);
  return (data ?? null) as OwnerProfile | null;
}
