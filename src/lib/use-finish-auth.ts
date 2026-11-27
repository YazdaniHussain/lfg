import { router } from "expo-router";
import { useEffect, useState } from "react";

import { homeFor, useAuth } from "@/lib/auth";

// After log in / sign up we must wait for the profile (to know the role)
// before moving on. Call start() once Supabase says the login worked.
//
// back = how many screens to go back to return the user where they were
// (e.g. "1" from the book screen -> login). Without it we go to their home tab.
export function useFinishAuth(back: string | undefined) {
  const { session, profile, profileLoading } = useAuth();
  const [waiting, setWaiting] = useState(false);

  useEffect(() => {
    if (!waiting || !session || profileLoading) return;
    const count = Number(back);
    if (count > 0 && router.canDismiss()) {
      router.dismiss(count);
    } else {
      router.replace(homeFor(profile?.role));
    }
  }, [waiting, session, profileLoading, profile, back]);

  return { start: () => setWaiting(true), finishing: waiting };
}
