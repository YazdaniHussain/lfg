import { distanceKm } from "@/lib/distance";
import { getUserLocation } from "@/lib/location";
import { supabase } from "@/lib/supabase";

export type Sport = "cricket" | "football";

// Only the columns the list needs. (Players aren't allowed to read
// licence or GSTIN columns at all, so we never use select("*") on turfs.)
const TURF_LIST_COLUMNS =
  "id, name, sports, is_outdoor, lat, lng, length_m, width_m, max_players, price_per_person";

export type TurfListItem = {
  id: string;
  name: string;
  sports: Sport[];
  is_outdoor: boolean;
  lat: number;
  lng: number;
  length_m: number;
  width_m: number;
  max_players: number;
  price_per_person: number;
};

export async function fetchActiveTurfs(): Promise<TurfListItem[]> {
  const { data, error } = await supabase
    .from("turfs")
    .select(TURF_LIST_COLUMNS)
    .eq("status", "active");

  if (error) {
    throw new Error(error.message);
  }
  return data as TurfListItem[];
}

export type TurfWithDistance = { turf: TurfListItem; km: number };

// Active turfs, nearest first, plus whether we used the Anantapur fallback.
export async function fetchNearbyTurfs(): Promise<{
  items: TurfWithDistance[];
  usingFallback: boolean;
}> {
  // Ask for location and fetch turfs at the same time, not one after the other.
  const [location, turfs] = await Promise.all([getUserLocation(), fetchActiveTurfs()]);

  const items = turfs
    .map((turf) => ({ turf, km: distanceKm(location.lat, location.lng, turf.lat, turf.lng) }))
    .sort((a, b) => a.km - b.km);

  return { items, usingFallback: location.isFallback };
}
