import { useEffect, useState } from "react";

import { supabase } from "@/lib/supabase";
import { validateUsername } from "@/lib/validation";

type Status = "idle" | "checking" | "free" | "taken" | "error";

// Checks a username as the user types: format first, then asks the database
// (is_username_available) 400 ms after they stop typing, so we don't send a
// request on every key press.
//
// ownUsername: when editing a profile, the user's current username counts as free.
export function useUsernameCheck(username: string, ownUsername: string | null = null) {
  const [status, setStatus] = useState<Status>("idle");
  const formatError = validateUsername(username);
  const isOwn = ownUsername !== null && username === ownUsername;

  useEffect(() => {
    if (formatError || isOwn) return;
    let ignore = false;
    const timer = setTimeout(() => {
      supabase.rpc("is_username_available", { p_username: username }).then(({ data, error }) => {
        if (ignore) return;
        if (error) setStatus("error");
        else setStatus(data ? "free" : "taken");
      });
    }, 400);
    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [username, formatError, isOwn]);

  // Call from onChangeText, so the hint says "Checking..." straight away.
  function markChecking() {
    setStatus("checking");
  }

  const error = formatError ?? (!isOwn && status === "taken" ? "Already taken, try another" : null);

  let hint: string | null = null;
  if (username && !formatError) {
    if (isOwn) hint = "This is your current username";
    else if (status === "checking") hint = "Checking...";
    else if (status === "free") hint = `@${username} is free`;
    else if (status === "error") hint = "Couldn't check right now";
  }

  return {
    error, // format problem or "taken"; null when fine
    hint, // text to show under the box when there's no error
    isFree: isOwn || status === "free", // safe to save
    markChecking,
  };
}
