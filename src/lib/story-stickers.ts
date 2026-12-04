// Story stickers (068): answering polls, sliders and questions, and the results.

import { supabase } from "@/lib/supabase";

export type PollResult = { kind: "poll"; counts: number[]; mine: number | null };
export type SliderResult = { kind: "slider"; avg: number | null; count: number; mine: number | null };
export type QuestionAnswer = { name: string; avatar_path: string | null; body: string; created_at: string };
export type QuestionResult = { kind: "question"; count: number; mine: string | null; answers: QuestionAnswer[] | null };
export type StickerResults = Record<string, PollResult | SliderResult | QuestionResult>;

export async function fetchStickerResults(storyId: string): Promise<StickerResults> {
  const { data, error } = await supabase.rpc("get_story_sticker_results", { p_story_id: storyId });
  if (error) throw new Error(error.message);
  return (data ?? {}) as StickerResults;
}

export async function answerSticker(storyId: string, stickerId: string, answer: { choice?: number; value?: number; body?: string }) {
  const { error } = await supabase.rpc("answer_story_sticker", {
    p_story_id: storyId,
    p_sticker_id: stickerId,
    p_choice: answer.choice ?? null,
    p_value: answer.value ?? null,
    p_body: answer.body ?? null,
  });
  if (error) throw new Error(error.message);
}

// "2d 4h" / "3h 12m" / "8m" / null when it's over
export function countdownText(until: string, now: number): string | null {
  const ms = new Date(until).getTime() - now;
  if (ms <= 0) return null;
  const m = Math.floor(ms / 60000);
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m % 60}m`;
  return `${Math.max(1, m)}m`;
}

// Only real web links, shown as their site name.
export const safeLink = (text: string) => /^https:\/\/[^\s/$.?#].[^\s]*$/i.test(text.trim());
export const linkSite = (text: string) =>
  text
    .replace(/^https:\/\//i, "")
    .replace(/^www\./i, "")
    .split(/[/?#]/)[0];
