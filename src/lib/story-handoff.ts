// "Share to LFG story" from the sticker screen: the sticker picture waits
// here while the story editor opens (a plain value in memory, nothing saved).

export type StickerHandoff = { uri: string; mode: "story" | "overlay"; aspect: number };

let pending: StickerHandoff | null = null;

export function handOverSticker(s: StickerHandoff) {
  pending = s;
}

// The editor takes it once (then it's gone).
export function takeSticker(): StickerHandoff | null {
  const s = pending;
  pending = null;
  return s;
}
