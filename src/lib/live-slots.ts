import { useEffect, useId, useRef } from "react";

import type { Slot } from "@/lib/slots";
import { supabase } from "@/lib/supabase";

// Listen for live changes to slots (Supabase Realtime) while a screen is open.
//
// filter: which rows to listen to, e.g. "turf_id=eq.<id>" (all slots of a turf)
//         or "id=eq.<id>" (one slot).
// onChange: called with the slot's new values every time someone books, joins
//           or cancels. The database's read rules still apply: you only get
//           changes for slots you're allowed to see.
export function useLiveSlots(filter: string | null, onChange: (slot: Slot) => void) {
  // Keep the latest callback without re-subscribing on every render.
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  });
  // A unique channel per screen: two screens listening to the same filter
  // (e.g. the same turf opened twice) must not share one channel.
  const instance = useId();

  useEffect(() => {
    if (!filter) return;

    // A channel is one open connection "topic". The name only has to be unique.
    const channel = supabase
      .channel(`slots:${filter}:${instance}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "slots", filter },
        (payload) => onChangeRef.current(payload.new as Slot)
      )
      .subscribe();

    // Leaving the screen (or changing filter): close the subscription, so we
    // stop receiving messages for a screen nobody is looking at.
    return () => {
      supabase.removeChannel(channel);
    };
  }, [filter, instance]);
}
