// Huddle (040): plan a real game inside chats. Start one on a free hour,
// send it to several friends; everyone sees the same live card and taps
// IN / OUT. The creator locks it: their spot is booked as an open game, and
// each friend who's IN pays their own spot through the normal Join screen.

import { useEffect, useId, useRef } from "react";

import { payFor } from "@/lib/payments";
import { supabase } from "@/lib/supabase";
import type { Sport } from "@/lib/turfs";

export type Huddle = {
  id: string;
  status: "open" | "locked" | "cancelled";
  need: number;
  i_am_creator: boolean;
  creator: string;
  slot_id: string;
  starts_at: string;
  ends_at: string;
  turf_id: string;
  turf_name: string;
  sport: Sport;
  price_per_person: number;
  slot_free: boolean; // still free (open huddle)
  slot_booked: number;
  slot_capacity: number | null;
  my_vote: boolean | null; // true IN, false OUT, null not answered
  i_paid: boolean;
  going: string[];
  not_going: string[];
};

const call = async <T,>(name: string, args: Record<string, unknown>): Promise<T> => {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
};

export const createHuddle = (slotId: string, need: number) => call<string>("create_huddle", { p_slot_id: slotId, p_need: need });
export const voteHuddle = (id: string, going: boolean) => call<void>("vote_huddle", { p_huddle_id: id, p_going: going });
// Lock the huddle and pay for your own spot (Razorpay); returns your booking id.
export const lockHuddle = (id: string) => payFor("lock_huddle", { huddle_id: id }, "Huddle: my spot").then((r) => r.booking_ids[0]);
export const cancelHuddle = (id: string) => call<void>("cancel_huddle", { p_huddle_id: id });
export const fetchHuddle = (id: string) => call<Huddle | null>("get_huddle", { p_huddle_id: id });

// Votes or the huddle itself changed: tell the card to reload.
export function useLiveHuddle(huddleId: string, slotId: string | undefined, onChange: () => void) {
  const channelId = useId();
  const cb = useRef(onChange);
  useEffect(() => {
    cb.current = onChange;
  }, [onChange]);
  useEffect(() => {
    let channel = supabase
      .channel(`huddle:${huddleId}:${channelId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "huddle_votes", filter: `huddle_id=eq.${huddleId}` }, () => cb.current())
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "huddles", filter: `id=eq.${huddleId}` }, () => cb.current());
    if (slotId) {
      // The hour itself: someone else booked it, spots got paid...
      channel = channel.on("postgres_changes", { event: "UPDATE", schema: "public", table: "slots", filter: `id=eq.${slotId}` }, () =>
        cb.current()
      );
    }
    channel.subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [huddleId, slotId, channelId]);
}
