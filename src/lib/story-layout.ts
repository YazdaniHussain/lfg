// A story as a LAYOUT: a background + pieces placed on a 9:16 canvas. Every
// phone redraws it the same way, so text and drawings also sit on videos.
// Positions are fractions of the canvas (x, y = the piece's centre), so it
// looks the same on any screen size.

import { Platform } from "react-native";

import type { StickerStyleId } from "@/lib/sticker-styles";

export type Stroke = { color: string; width: number; points: number[]; brush?: "pen" | "arrow" | "highlighter" | "glow" }; // x,y,x,y... (x 0..1000, y 0..1778)

export type Background =
  | { kind: "color"; color: string }
  | { kind: "gradient"; colors: [string, string] }
  | { kind: "art"; key: string } // a chat background design, e.g. "aura:orbit"
  | { kind: "photo"; path?: string; uri?: string; blur: boolean }; // a photo filling the page

type Placed = {
  id: string;
  x: number; // centre, 0..1 of canvas width
  y: number; // centre, 0..1 of canvas height
  scale: number; // media: width as a fraction of the canvas width; text: size multiplier
  rot: number; // degrees
};

export type MediaItem = Placed & {
  type: "media";
  kind: "photo" | "video";
  aspect: number; // width / height of the picture
  path?: string; // in the "stories" bucket (once uploaded)
  uri?: string; // a local file (editor only, before uploading)
  mimeType?: string | null;
  durationMs?: number | null;
  beforeFill?: { x: number; y: number; scale: number; rot: number }; // "Fill" again = back to this
  png?: boolean; // an LFG sticker: kept as PNG so see-through parts stay see-through
};

// Fill the whole page with a photo / video (no gaps); again = back as it was.
export function toggleFill(item: MediaItem): MediaItem {
  if (item.beforeFill) {
    const { beforeFill, ...rest } = item;
    return { ...rest, ...beforeFill };
  }
  return {
    ...item,
    beforeFill: { x: item.x, y: item.y, scale: item.scale, rot: item.rot },
    x: 0.5,
    y: 0.5,
    rot: 0,
    scale: Math.max(1, CANVAS_RATIO * item.aspect), // wide enough that its height covers the page too
  };
}

export type FontId = "classic" | "modern" | "serif" | "typewriter" | "strong";
export type TextItem = Placed & {
  type: "text";
  text: string;
  font: FontId;
  color: string;
  bg: "none" | "solid" | "soft"; // solid = coloured box, soft = dark see-through box
  align: "left" | "center" | "right";
};

// Stickers (068). The text field holds what each one says:
//   mention  -> "riya_7" (a player's username)   location -> the turf's name (+ turfId)
//   hashtag  -> "sundayfootball"                  link     -> "https://..."
//   countdown-> its title (+ until)               emoji    -> the emoji
//   slider   -> the prompt (+ emoji)              poll     -> the question (+ options)
//   question -> the prompt
export type StickerKind = "mention" | "location" | "hashtag" | "link" | "countdown" | "emoji" | "slider" | "poll" | "question" | "music";
export type StickerTone = "light" | "dark" | "lime" | "pink";
export type StickerItem = Placed & {
  type: "sticker";
  kind: StickerKind;
  text: string;
  tone: StickerTone;
  emoji?: string; // slider
  options?: string[]; // poll: 2-4
  until?: string; // countdown: ISO time
  turfId?: string; // location
  look?: MusicLook; // music: how the song shows
};

// A song on the story: the part that plays (5-60 s, 15 by default), and its
// timed lyrics for that part (t = seconds from the clip's start; empty if none are known).
export const MUSIC_CLIP = 15;
export const CLIP_LENGTHS = [5, 10, 15, 30, 60];
export const clipLength = (m: StoryMusic) => m.length ?? MUSIC_CLIP; // older stories have no length
export type MusicLook = "cover" | "pill" | "float" | "karaoke" | "big";
export type StoryMusic = {
  id: string;
  title: string;
  artist: string;
  cover: string | null;
  audio: string;
  start: number;
  length?: number; // seconds that play
  duration: number; // the whole song, seconds
  lyrics: { t: number; line: string }[];
};

export type Item = MediaItem | TextItem | StickerItem;
export type Layout = {
  v: 1;
  bg: Background;
  items: Item[];
  drawing: Stroke[];
  style?: StickerStyleId | null; // a Gen Z style (Chrome, Acid, ...): redraws the story around the pieces
  seed?: string; // where the style's decorations go ("Remix" changes it)
  music?: StoryMusic | null; // plays while the story shows; videos are muted then
};

// The main photo / video (the style's decorations sit around it).
export const mainMedia = (l: Layout) => l.items.find((i): i is MediaItem => i.type === "media") ?? null;

export const CANVAS_RATIO = 16 / 9; // height / width
export const DRAW_H = 1778; // drawing coordinates: 1000 wide x 1778 high

export const newId = () => Math.random().toString(36).slice(2, 10);

export const emptyLayout = (bg: Background = { kind: "gradient", colors: ["#1B1F3B", "#0B0B0B"] }): Layout => ({
  v: 1,
  bg,
  items: [],
  drawing: [],
});

// Fit a picture so it's fully visible (not cropped) and as big as fits.
export function fitMedia(aspect: number): Pick<MediaItem, "x" | "y" | "scale" | "rot"> {
  const maxW = 0.92;
  const maxH = 0.8; // of canvas height
  const widthIfHeightLimited = maxH * CANVAS_RATIO * aspect; // in canvas widths
  return { x: 0.5, y: 0.5, scale: Math.min(maxW, widthIfHeightLimited), rot: 0 };
}

export const FONTS: { id: FontId; label: string }[] = [
  { id: "classic", label: "Classic" },
  { id: "modern", label: "Modern" },
  { id: "serif", label: "Serif" },
  { id: "typewriter", label: "Type" },
  { id: "strong", label: "Strong" },
];

export function fontStyle(font: FontId) {
  switch (font) {
    case "modern":
      return { fontWeight: "300" as const, letterSpacing: 0.5 };
    case "serif":
      return { fontFamily: Platform.select({ ios: "Georgia", android: "serif", default: "Georgia, serif" }), fontWeight: "700" as const };
    case "typewriter":
      return {
        fontFamily: Platform.select({ ios: "Courier", android: "monospace", default: "ui-monospace, monospace" }),
        fontWeight: "700" as const,
      };
    case "strong":
      return { fontWeight: "900" as const, fontStyle: "italic" as const, textTransform: "uppercase" as const, letterSpacing: -0.5 };
    default:
      return { fontWeight: "900" as const };
  }
}

export const TEXT_COLORS = ["#FFFFFF", "#0B0B0B", "#C6FF00", "#FF4FD8", "#3DF2FF", "#FFB38A", "#B79CFF", "#FF3B4E", "#FFE14D", "#22C55E"];
export const SOLID_COLORS = ["#0B0B0B", "#FFFFFF", "#C6FF00", "#FF4FD8", "#3DF2FF", "#7A5CFF", "#FF3B4E", "#FFB38A", "#1E8E5A", "#F2F1EC"];
export const GRADIENTS: [string, string][] = [
  ["#1B1F3B", "#0B0B0B"],
  ["#C6FF00", "#1E8E5A"],
  ["#FF4FD8", "#7A5CFF"],
  ["#3DF2FF", "#7A5CFF"],
  ["#FFB38A", "#FF4FD8"],
  ["#FFE14D", "#FF3B4E"],
  ["#0B0B0B", "#3D1A66"],
  ["#F2F1EC", "#B79CFF"],
];

// Files the layout uses (uploaded ones).
export const layoutPaths = (l: Layout) => [
  ...(l.bg.kind === "photo" && l.bg.path ? [l.bg.path] : []),
  ...l.items.flatMap((i) => (i.type === "media" && i.path ? [i.path] : [])),
];
// How long it plays: the first video's length, else a photo's 6 seconds.
export const layoutDuration = (l: Layout) => {
  const video = l.items.find((i): i is MediaItem => i.type === "media" && i.kind === "video");
  return video ? Math.min(60000, Math.max(1000, video.durationMs ?? 15000)) : null;
};
