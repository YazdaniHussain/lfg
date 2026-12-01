import { BlurTargetView, BlurView } from "expo-blur";
import { type ComponentRef, type ReactNode, useRef } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { G } from "react-native-svg";

import { STYLE_PIECES } from "@/components/chat/bubble-decor";
import { type BarTheme, girlyLook } from "@/components/chat/girly-themes";
import { Backdrop, StyleDefs } from "@/components/stickers/styled/style-parts";
import { CHERRY, CYAN, LIME, PINK, STICKER_STYLES, type StickerStyleId } from "@/lib/sticker-styles";

// Chat backgrounds made from the real Gen Z style packs of the LFG stickers
// (Chrome, Acid, Sticker, Aura, Swiss, Sort, 8-Bit). The background is only
// the style's SURFACE (colours, grid, glow, streaks), softly blurred so the
// messages are easy to read; the style's little objects (stars, chrome balls,
// bursts, pixel hearts...) sit on the message bubbles instead (bubble-decor.tsx).
// 5 versions per style, saved as a key like "chrome:s2" (shared by both people, 043).

export const STYLE_VARIANTS = [
  { id: "s1", label: "Classic" },
  { id: "s2", label: "Zoom" },
  { id: "s3", label: "Mirror" },
  { id: "s4", label: "Flip" },
  { id: "s5", label: "Turn" },
] as const;
type Variant = (typeof STYLE_VARIANTS)[number]["id"];

const STYLE_IDS = STICKER_STYLES.map((s) => s.id);

export function parseStyleBg(key: string | null | undefined): { style: StickerStyleId; variant: Variant } | null {
  const [style, variant] = (key ?? "").split(":");
  if (!STYLE_IDS.includes(style as StickerStyleId) || !STYLE_VARIANTS.some((v) => v.id === variant)) return null;
  return { style: style as StickerStyleId, variant: variant as Variant };
}

export const styleBgLabel = (key: string) => {
  const p = parseStyleBg(key);
  if (!p) return null;
  return `${STICKER_STYLES.find((s) => s.id === p.style)?.label} · ${STYLE_VARIANTS.find((v) => v.id === p.variant)?.label}`;
};

const W = 1080;
const H = 1920;

// How each version moves the surface: zoomed in, mirrored, upside down, half-turned.
const TRANSFORMS: Record<Variant, string | undefined> = {
  s1: undefined,
  s2: `translate(${W / 2} ${H / 2}) scale(1.7) translate(${-W / 2} ${-H / 2})`,
  s3: `translate(${W} 0) scale(-1 1)`,
  s4: `translate(0 ${H}) scale(1 -1)`,
  s5: `rotate(180 ${W / 2} ${H / 2})`,
};

// One style background, filling its box (cut to fit, never squashed). Sharp: the picker's thumbnails.
export function StyleChatArt({ style, variant }: { style: StickerStyleId; variant: Variant }) {
  return (
    <Svg style={StyleSheet.absoluteFill} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" pointerEvents="none">
      <StyleDefs />
      <G transform={TRANSFORMS[variant]}>
        <Backdrop style={style} seed={`chat-${variant}`} width={W} height={H} bare />
      </G>
    </Svg>
  );
}

// Light styles get a light blur, dark ones a dark blur.
const LIGHT: StickerStyleId[] = ["brutal", "swiss", "love"];

// The same background, softly blurred, behind the messages.
// Android blurs only what's inside a BlurTargetView; iOS and web blur what's behind the BlurView.
export function BlurredStyleChatArt({ style, variant }: { style: StickerStyleId; variant: Variant }) {
  const target = useRef<ComponentRef<typeof View>>(null);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <BlurTargetView ref={target} style={StyleSheet.absoluteFill}>
        <StyleChatArt style={style} variant={variant} />
      </BlurTargetView>
      <BlurView
        blurTarget={target}
        intensity={22}
        tint={LIGHT.includes(style) ? "light" : "dark"}
        blurMethod="dimezisBlurViewSdk31Plus"
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}

// ---------- bubbles per style ----------
export type BubbleTheme = {
  mine: { bg: string; text: string; border?: string };
  theirs: { bg: string; text: string; border?: string };
  bar: BarTheme; // the top bar (name, call, search, ⋯) and the message bar (+, text box, send)
  pieces: (() => ReactNode)[]; // the little stickers some bubbles get
  decorKey: string;
};

type Bubbles = Pick<BubbleTheme, "mine" | "theirs">;

const BUBBLES: Record<StickerStyleId, Bubbles> = {
  chrome: { mine: { bg: "#E4E9F0", text: "#0B0B0B", border: "#8D96A3" }, theirs: { bg: "#1A1D23", text: "#FFFFFF", border: "#8D96A3" } },
  acid: { mine: { bg: LIME, text: "#000000" }, theirs: { bg: "#000000", text: LIME, border: LIME } },
  brutal: { mine: { bg: PINK, text: "#000000", border: "#000000" }, theirs: { bg: "#FFFFFF", text: "#000000", border: "#000000" } },
  aura: {
    mine: { bg: "#B79CFF", text: "#1B1030" },
    theirs: { bg: "rgba(255,255,255,0.16)", text: "#FFFFFF", border: "rgba(255,255,255,0.35)" },
  },
  swiss: { mine: { bg: "#0B0B0B", text: "#F2F1EC" }, theirs: { bg: "#FFFFFF", text: "#0B0B0B", border: "#0B0B0B" } },
  sort: { mine: { bg: PINK, text: "#000000" }, theirs: { bg: "#111111", text: "#FFFFFF", border: CYAN } },
  pixel: { mine: { bg: PINK, text: "#120A24" }, theirs: { bg: "#3D1A66", text: "#E9FF8C", border: LIME } },
  love: { mine: { bg: CHERRY, text: "#FFF4F6" }, theirs: { bg: "#FFF7F8", text: "#5A1424", border: "#E8AFBB" } },
};

// The top bar and message bar of each style.
const BARS: Record<StickerStyleId, BarTheme> = {
  chrome: {
    bg: "#0B0D11",
    fg: "#F4F6F9",
    muted: "#8D96A3",
    accent: "#E4E9F0",
    onAccent: "#0B0B0B",
    field: "#1A1D23",
    border: "#3A3F47",
    light: false,
  },
  acid: { bg: "#000000", fg: LIME, muted: "#7FA300", accent: LIME, onAccent: "#000000", field: "#0A0A0A", border: LIME, light: false },
  brutal: {
    bg: LIME,
    fg: "#000000",
    muted: "#2A2A2A",
    accent: PINK,
    onAccent: "#000000",
    field: "#FFFFFF",
    border: "#000000",
    light: true,
  },
  aura: {
    bg: "#15111D",
    fg: "#FFFFFF",
    muted: "#B9B2CC",
    accent: "#B79CFF",
    onAccent: "#1B1030",
    field: "rgba(255,255,255,0.1)",
    border: "rgba(255,255,255,0.25)",
    light: false,
  },
  swiss: {
    bg: "#F2F1EC",
    fg: "#0B0B0B",
    muted: "#5A5A55",
    accent: "#E8322B",
    onAccent: "#FFFFFF",
    field: "#FFFFFF",
    border: "#0B0B0B",
    light: true,
  },
  sort: { bg: "#050505", fg: "#FFFFFF", muted: "#8A8A8A", accent: PINK, onAccent: "#000000", field: "#111111", border: CYAN, light: false },
  pixel: {
    bg: "#120A24",
    fg: "#E9FF8C",
    muted: "#B58CFF",
    accent: PINK,
    onAccent: "#120A24",
    field: "#1C0F3A",
    border: LIME,
    light: false,
  },
  love: {
    bg: "#FBEDEF",
    fg: "#5A1424",
    muted: "#9C5A66",
    accent: CHERRY,
    onAccent: "#FFF4F6",
    field: "#FFFFFF",
    border: "#E8AFBB",
    light: true,
  },
};

// Everything a chat background changes: bubbles, bars, bubble stickers (null = the app's normal look).
export const bubbleThemeFor = (bgKey: string | null | undefined): BubbleTheme | null => {
  const girly = girlyLook(bgKey);
  if (girly) return girly;
  const p = parseStyleBg(bgKey);
  return p ? { ...BUBBLES[p.style], bar: BARS[p.style], pieces: STYLE_PIECES[p.style], decorKey: p.style } : null;
};
