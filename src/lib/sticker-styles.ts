// Gen Z style packs for the tournament and stats stickers (the game sticker
// keeps its own generative art). A style changes the background, the frame
// around the real-data art, the headline treatment and the decorations, in
// both the full story and the see-through overlay.

import { Platform } from "react-native";

export type StickerStyleId = "chrome" | "acid" | "brutal" | "aura" | "swiss" | "sort" | "pixel" | "love";

export type StickerStyle = {
  id: StickerStyleId;
  label: string; // shown on the style bar
  swatch: [string, string]; // two colours for the little chip on the style bar
  body: string; // colour of normal lines on the full story
  dim: string; // colour of small / footer text on the full story
  light: boolean; // light background (story text is dark)
  mono: boolean; // uses the pixel (monospace) font
};

export const STICKER_STYLES: StickerStyle[] = [
  { id: "chrome", label: "Chrome", swatch: ["#E8ECF1", "#C6FF00"], body: "#D7DCE3", dim: "#8D96A3", light: false, mono: false },
  { id: "acid", label: "Acid", swatch: ["#000000", "#C6FF00"], body: "#C6FF00", dim: "#7FA300", light: false, mono: false },
  { id: "brutal", label: "Sticker", swatch: ["#C6FF00", "#FF5ACD"], body: "#0B0B0B", dim: "#2A2A2A", light: true, mono: false },
  { id: "aura", label: "Aura", swatch: ["#B79CFF", "#FFB38A"], body: "#F2EEFF", dim: "#B9B2CC", light: false, mono: false },
  { id: "swiss", label: "Swiss", swatch: ["#F2F1EC", "#0B0B0B"], body: "#0B0B0B", dim: "#5A5A55", light: true, mono: false },
  { id: "sort", label: "Sort", swatch: ["#FF4FD8", "#C6FF00"], body: "#EDEDED", dim: "#8A8A8A", light: false, mono: false },
  { id: "pixel", label: "8-Bit", swatch: ["#3D1A66", "#FF4FD8"], body: "#E9FF8C", dim: "#B58CFF", light: false, mono: true },
  // Love: modern, Pinterest-y (blush, cherry red, satin bows, thin outline hearts, serif italics), never cartoon-cringe
  { id: "love", label: "Love", swatch: ["#F6D6DC", "#B3122E"], body: "#5A1424", dim: "#9C5A66", light: true, mono: false },
];

export const styleById = (id: StickerStyleId) => STICKER_STYLES.find((s) => s.id === id) ?? STICKER_STYLES[0];

export const LIME = "#C6FF00";
export const PINK = "#FF4FD8";
export const CYAN = "#3DF2FF";
export const CHERRY = "#B3122E"; // Love: the deep cherry red
export const BLUSH = "#F7DDE2"; // Love: the soft pink

// The Love style's font: an elegant serif (used in italics).
export const SERIF_FONT = Platform.select({
  web: 'Georgia, "Times New Roman", serif',
  ios: "Georgia",
  default: "serif",
});

// The pixel style's font: a monospace system font on every platform.
export const PIXEL_FONT = Platform.select({
  web: 'ui-monospace, "Cascadia Mono", "Courier New", monospace',
  ios: "Courier",
  default: "monospace",
});
