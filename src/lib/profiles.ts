import type { MyStats } from "@/lib/stats";
import { supabase } from "@/lib/supabase";

export type PlayerSearchResult = {
  username: string;
  avatar_path: string | null;
  is_private: boolean;
};

// Players whose username contains the text (min 2 characters).
export async function searchPlayers(query: string): Promise<PlayerSearchResult[]> {
  const { data, error } = await supabase.rpc("search_players", { p_query: query });
  if (error) throw new Error(error.message);
  return (data ?? []) as PlayerSearchResult[];
}

export type PublicProfile = {
  username: string;
  avatar_path: string | null;
  is_private: boolean;
  is_me: boolean;
  followers?: number; // counts show even for private accounts (like Instagram)
  following?: number;
  i_follow?: boolean;
  // Only for public accounts (or your own):
  bio?: string | null;
  member_since?: string; // "Nov 2026"
  stats?: MyStats;
  photos?: ProfilePhoto[]; // from the player's reviews, newest first
};

export type ProfilePhoto = { path: string; turf_id: string; turf_name: string };

// Never contains gender, email, phone or full name (the database builds it field by field).
export async function fetchPublicProfile(username: string): Promise<PublicProfile | null> {
  const { data, error } = await supabase.rpc("get_public_profile", { p_username: username });
  if (error) throw new Error(error.message);
  return (data ?? null) as PublicProfile | null;
}
