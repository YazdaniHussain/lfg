// Getting photos ready to send in chat: shrink to at most 1600 px wide and
// save as JPEG (sharp on a phone, a few hundred KB instead of several MB).
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

import { fetchMyGames, groupOf } from "@/lib/games";
import { PERIOD_LABEL, skyAt } from "@/lib/sky";
import { formatClock } from "@/lib/time";
import type { SnapStamp } from "@/lib/chat";

const MAX = 1600;

export async function shrinkPhoto(uri: string): Promise<{ uri: string; width: number; height: number }> {
  const original = await ImageManipulator.manipulate(uri).renderAsync();
  const ctx = ImageManipulator.manipulate(uri);
  if (original.width > MAX) ctx.resize({ width: MAX });
  const image = await ctx.renderAsync();
  const saved = await image.saveAsync({ compress: 0.82, format: SaveFormat.JPEG });
  return { uri: saved.uri, width: saved.width, height: saved.height };
}

// Pitch Report stamp: the turf of your game happening now (or starting within
// 4 hours), the time and the real sky. It disappears when that game ends,
// or after 3 hours if you have no game right now.
export async function pitchReportStamp(): Promise<{ stamp: SnapStamp; expiresAt: string }> {
  const now = new Date();
  const nowIso = now.toISOString();
  let turf: string | null = null;
  let expires = now.getTime() + 3 * 3600 * 1000;
  try {
    const games = await fetchMyGames();
    const soon = games
      .filter((g) => g.slot && groupOf(g) === "upcoming")
      .filter((g) => new Date(g.slot!.starts_at).getTime() - now.getTime() < 4 * 3600 * 1000)
      .sort((a, b) => a.slot!.starts_at.localeCompare(b.slot!.starts_at))[0];
    if (soon?.slot) {
      turf = soon.slot.turf.name;
      expires = Math.min(new Date(soon.slot.ends_at).getTime(), now.getTime() + 11.5 * 3600 * 1000);
    }
  } catch {
    // no games info: a plain stamp
  }
  const sky = skyAt(nowIso);
  return {
    stamp: { turf, time: formatClock(nowIso), sky: PERIOD_LABEL[sky.period].replace(" game", "") },
    expiresAt: new Date(expires).toISOString(),
  };
}
