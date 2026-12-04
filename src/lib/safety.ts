// Store-readiness (065): delete my account, and report content.

import { supabase } from "@/lib/supabase";

// Asks the server to delete this account (delete-account Edge Function).
// Throws the server's reason if it can't yet (an upcoming game, a refund...).
export async function deleteMyAccount(): Promise<void> {
  const { data, error } = await supabase.functions.invoke("delete-account", { body: {} });
  // the function answers {error: "..."} with a 400 when something must be finished first
  if (error) {
    const body = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error(body?.error ?? "Couldn't delete the account. Please try again.");
  }
  if ((data as { error?: string })?.error) throw new Error((data as { error: string }).error);
}

export type ReportKind = "post" | "story" | "post_comment" | "story_comment" | "message" | "profile" | "group";
export type ReportReason = "spam" | "nudity" | "harassment" | "violence" | "scam" | "false_info" | "other";

export const REPORT_REASONS: { id: ReportReason; label: string }[] = [
  { id: "spam", label: "Spam" },
  { id: "nudity", label: "Nudity or sexual content" },
  { id: "harassment", label: "Bullying, hate or harassment" },
  { id: "violence", label: "Violence or threats" },
  { id: "scam", label: "Scam or fraud" },
  { id: "false_info", label: "False information" },
  { id: "other", label: "Something else" },
];

// "hidden" = enough people reported it, so it's hidden now; "reported" = noted.
export async function reportContent(
  kind: ReportKind,
  targetId: string,
  reason: ReportReason,
  details: string
): Promise<"hidden" | "reported"> {
  const { data, error } = await supabase.rpc("report_content", {
    p_kind: kind,
    p_target_id: targetId,
    p_reason: reason,
    p_details: details.trim() || null,
  });
  if (error) throw new Error(error.message);
  return data as "hidden" | "reported";
}

// A player's account from their profile page (it knows the @username, 066).
export async function reportUser(username: string, reason: ReportReason, details: string): Promise<"hidden" | "reported"> {
  const { data, error } = await supabase.rpc("report_user", { p_username: username, p_reason: reason, p_details: details.trim() || null });
  if (error) throw new Error(error.message);
  return data as "hidden" | "reported";
}
