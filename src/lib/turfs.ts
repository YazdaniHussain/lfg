import { distanceKm } from "@/lib/distance";
import { getUserLocation } from "@/lib/location";
import { supabase } from "@/lib/supabase";

export type Sport = "cricket" | "football" | "badminton" | "tennis" | "pickleball" | "basketball" | "volleyball" | "hockey" | "kabaddi";

// Only the columns the list needs. (Players aren't allowed to read
// licence or GSTIN columns at all, so we never use select("*") on turfs.)
const TURF_LIST_COLUMNS =
  "id, name, sports, is_outdoor, lat, lng, length_m, width_m, max_players, price_per_person, price_per_hour, rating_sum, rating_count";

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
  price_per_person: number; // individual booking: per person
  price_per_hour: number; // group booking: whole turf for one hour
  rating_sum: number; // average = sum / count (kept up to date by add_review)
  rating_count: number;
};

export async function fetchActiveTurfs(): Promise<TurfListItem[]> {
  const { data, error } = await supabase.from("turfs").select(TURF_LIST_COLUMNS).eq("status", "active");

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
  origin: { lat: number; lng: number }; // where distances are measured from
}> {
  // Ask for location and fetch turfs at the same time, not one after the other.
  const [location, turfs] = await Promise.all([getUserLocation(), fetchActiveTurfs()]);

  const items = turfs.map((turf) => ({ turf, km: distanceKm(location.lat, location.lng, turf.lat, turf.lng) })).sort((a, b) => a.km - b.km);

  return { items, usingFallback: location.isFallback, origin: { lat: location.lat, lng: location.lng } };
}

// ---------- Turf page ----------

const TURF_DETAIL_COLUMNS =
  "id, name, address, sports, is_outdoor, lat, lng, length_m, width_m, area_sqm, max_players, " +
  "price_per_person, price_per_hour, photo_paths, rating_sum, rating_count, owner_id, doc_check_status, " +
  "turf_sports(sport, max_players, price_per_person)";

export type TurfDetails = {
  id: string;
  name: string;
  address: string;
  sports: Sport[];
  is_outdoor: boolean;
  lat: number;
  lng: number;
  length_m: number;
  width_m: number;
  area_sqm: number;
  max_players: number; // individual bookings fill up to this
  price_per_person: number;
  price_per_hour: number;
  photo_paths: string[];
  rating_sum: number;
  rating_count: number;
  owner_id: string | null; // null = a demo turf (no owner page)
  doc_check_status: "verified" | "mismatch" | "unreadable" | null; // only "verified" is shown (badge)
  turf_sports: { sport: Sport; max_players: number; price_per_person: number }[] | null; // 063: rules per sport
};

// Returns null if the turf doesn't exist or isn't visible (e.g. hidden).
export async function fetchTurfDetails(id: string): Promise<TurfDetails | null> {
  const { data, error } = await supabase.from("turfs").select(TURF_DETAIL_COLUMNS).eq("id", id).eq("status", "active").maybeSingle(); // 0 rows -> null instead of an error

  if (error) {
    throw new Error(error.message);
  }
  return data as TurfDetails | null;
}

// Turf photos live in the public "media" bucket; turn a stored path into a URL.
export function mediaUrl(path: string): string {
  return supabase.storage.from("media").getPublicUrl(path).data.publicUrl;
}
