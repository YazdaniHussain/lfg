import { sendRefundsNow } from "@/lib/payments";
import { supabase } from "@/lib/supabase";
import type { Sport } from "@/lib/turfs";

// ---------- Player: my bookings ("My games") ----------

export type MyGame = {
  id: string;
  user_id: string; // who paid; not you = you joined with the code
  code: string;
  spots: number; // players in this booking
  amount: number;
  role: "host" | "joiner";
  status: "confirmed" | "cancelled";
  payment_status: "paid" | "refunded";
  cancel_fee: number; // kept by the turf when cancelled late (025); refund = amount - cancel_fee
  slot: {
    id: string;
    starts_at: string;
    ends_at: string;
    mode: "individual" | "group" | null;
    visibility: "open" | "locked" | null;
    capacity: number | null;
    booked_count: number;
    turf: {
      id: string;
      name: string;
      address: string;
      lat: number;
      lng: number;
      is_outdoor: boolean; // outdoor: show the chance of rain
      sports: Sport[];
      length_m: number;
      width_m: number;
      max_players: number; // these three decide the players an individual game needs
      price_per_person: number;
      price_per_hour: number;
    };
  } | null; // null if the turf was hidden after reports
};

const GAME_COLUMNS =
  "id, user_id, code, spots, amount, role, status, payment_status, cancel_fee, " +
  "slot:slots(id, starts_at, ends_at, mode, visibility, capacity, booked_count, turf:turfs(id, name, address, lat, lng, is_outdoor, sports, length_m, width_m, max_players, price_per_person, price_per_hour))";

// Bookings are private: the database returns your own, plus ones you joined
// with a code ("bookings: read own or playing in" rule, 011).
export async function fetchMyGames(): Promise<MyGame[]> {
  const { data, error } = await supabase.from("bookings").select(GAME_COLUMNS).order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as MyGame[];
}

export async function fetchMyGame(bookingId: string): Promise<MyGame | null> {
  const { data, error } = await supabase.from("bookings").select(GAME_COLUMNS).eq("id", bookingId).maybeSingle();
  if (error) throw new Error(error.message);
  return data as unknown as MyGame | null;
}

export type GameGroup = "upcoming" | "past" | "cancelled";

export function groupOf(game: MyGame, now = Date.now()): GameGroup {
  if (game.status === "cancelled") return "cancelled";
  if (game.slot && new Date(game.slot.ends_at).getTime() < now) return "past";
  return "upcoming";
}

// Same 1-hour rule as cancel_booking in the database (012_cancel_cutoff.sql).
export const CANCEL_CUTOFF_MS = 1 * 60 * 60 * 1000;

export function isPayer(game: MyGame, myId: string | null | undefined): boolean {
  return !!myId && game.user_id === myId;
}

export function canCancel(game: MyGame, now = Date.now()): boolean {
  return game.status === "confirmed" && game.slot !== null && new Date(game.slot.starts_at).getTime() - now >= CANCEL_CUTOFF_MS;
}

export async function cancelBooking(bookingId: string): Promise<"cancelled" | "game_cancelled"> {
  const { data, error } = await supabase.rpc("cancel_booking", { p_booking_id: bookingId });
  if (error) throw new Error(error.message);
  sendRefundsNow(); // the refund (minus any fee) goes back through Razorpay
  return data as "cancelled" | "game_cancelled";
}

// ---------- Join with code (friends add themselves) ----------

export type BookingPreview = {
  booking_id: string;
  slot_id: string;
  turf_name: string;
  starts_at: string;
  ends_at: string;
  payer: string | null; // @username of whoever paid
  players: number; // players in the booking
  joined: number; // how many of them are on the app (payer included)
  status: "confirmed" | "cancelled";
  i_am_in: boolean;
};

export async function fetchBookingPreview(code: string): Promise<BookingPreview | null> {
  const { data, error } = await supabase.rpc("booking_preview", { p_code: code });
  if (error) throw new Error(error.message);
  return ((data ?? []) as BookingPreview[])[0] ?? null;
}

// "I'm playing in this booking". Returns the booking id (to open its pass).
export async function claimSpotByCode(code: string): Promise<string> {
  const { data, error } = await supabase.rpc("claim_spot_by_code", { p_code: code });
  if (error) throw new Error(error.message);
  return data as string;
}

// "I'm not playing": frees your spot so another friend can join.
export async function leaveBookingSpot(bookingId: string): Promise<void> {
  const { error } = await supabase.rpc("leave_booking_spot", { p_booking_id: bookingId });
  if (error) throw new Error(error.message);
}

// ---------- Owner: bookings at my turf ----------

export type TurfBookingRow = {
  slot_id: string;
  starts_at: string;
  ends_at: string;
  mode: "individual" | "group" | null;
  visibility: "open" | "locked" | null;
  capacity: number | null;
  booked_count: number;
  booking_id: string;
  code: string;
  username: string | null;
  full_name: string;
  players: number;
  role: "host" | "joiner";
  amount: number;
  arrived_at: string | null;
  no_show: boolean;
};

export type SlotBookings = {
  slotId: string;
  startsAt: string;
  endsAt: string;
  mode: "individual" | "group" | null;
  visibility: "open" | "locked" | null;
  capacity: number | null;
  bookedCount: number;
  total: number;
  bookings: TurfBookingRow[];
};

// One turf, one IST day (dayKey "2026-11-28"). Owner of that turf only.
export async function fetchTurfBookings(turfId: string, dayKey: string): Promise<SlotBookings[]> {
  const { data, error } = await supabase.rpc("get_turf_bookings", { p_turf_id: turfId, p_day: dayKey });
  if (error) throw new Error(error.message);

  // Rows come one per booking; group them under their slot.
  const bySlot = new Map<string, SlotBookings>();
  for (const row of (data ?? []) as TurfBookingRow[]) {
    let group = bySlot.get(row.slot_id);
    if (!group) {
      group = {
        slotId: row.slot_id,
        startsAt: row.starts_at,
        endsAt: row.ends_at,
        mode: row.mode,
        visibility: row.visibility,
        capacity: row.capacity,
        bookedCount: row.booked_count,
        total: 0,
        bookings: [],
      };
      bySlot.set(row.slot_id, group);
    }
    group.bookings.push(row);
    group.total += row.amount;
  }
  return [...bySlot.values()];
}

export async function markArrived(bookingId: string): Promise<string> {
  const { data, error } = await supabase.rpc("mark_arrived", { p_booking_id: bookingId });
  if (error) throw new Error(error.message);
  return data as string;
}

export async function markNoShow(bookingId: string): Promise<void> {
  const { error } = await supabase.rpc("mark_no_show", { p_booking_id: bookingId });
  if (error) throw new Error(error.message);
}
