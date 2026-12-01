import { Platform, StyleSheet, Text, View, type TextStyle } from "react-native";
import Svg from "react-native-svg";

import { Backdrop, Decor, StyleDefs, Title, type Box } from "@/components/stickers/styled/style-parts";
import { CHERRY, CYAN, LIME, PINK, PIXEL_FONT, SERIF_FONT, type StickerStyleId } from "@/lib/sticker-styles";

// Story STYLES (not backgrounds): the same Gen Z style packs as the LFG
// stickers (Chrome, Acid, Sticker, Aura, Swiss, Sort, 8-Bit), applied to a
// story. A style redraws the whole story around your pieces:
//   StyleBackdrop - the style's full backdrop + its "LFG" title
//   StyleWash     - (snap-filters.tsx) the style laid over each photo / video
//                   like a FILTER: the photo is never cut or boxed, put it anywhere
//   StyleDecor    - its decorations around the main photo (stars, chrome
//                   balls, wire ball, burst, glitch streaks, pixels...)
//   styledText    - your text in the style's lettering
// All drawn in the stickers' 1080 x 1920 units, so they look the same.

export const STORY_W = 1080;
export const STORY_H = 1920;

export function StyleBackdrop({ style, seed }: { style: StickerStyleId; seed: string }) {
  return (
    <Svg style={StyleSheet.absoluteFill} viewBox={`0 0 ${STORY_W} ${STORY_H}`} preserveAspectRatio="none" pointerEvents="none">
      <StyleDefs />
      <Backdrop style={style} seed={seed} width={STORY_W} height={STORY_H} />
      <Title style={style} x={70} y={130} size={84} text="LFG" />
    </Svg>
  );
}

// Decorations around the main photo (box in story units, not turned).
export function StyleDecor({ style, seed, around }: { style: StickerStyleId; seed: string; around: Box | null }) {
  if (!around) return null;
  return (
    <Svg style={StyleSheet.absoluteFill} viewBox={`0 0 ${STORY_W} ${STORY_H}`} preserveAspectRatio="none" pointerEvents="none">
      <StyleDefs />
      <Decor style={style} seed={seed} around={around} />
    </Svg>
  );
}

// ---------- text in the style's lettering ----------
const mono = Platform.select({ web: 'ui-monospace, "Courier New", monospace', ios: "Courier", default: "monospace" }) ?? PIXEL_FONT;

type TextLook = { text: TextStyle; box?: TextStyle; ghosts?: { color: string; x: number; y: number }[]; case?: "upper" | "lower" };

const LOOKS: Record<StickerStyleId, TextLook> = {
  // silver letters with a dark edge and a lime glow
  chrome: {
    text: { color: "#F4F6F9", fontWeight: "900", fontStyle: "italic", textShadowColor: LIME, textShadowRadius: 10 },
    case: "upper",
  },
  acid: {
    text: {
      color: LIME,
      fontWeight: "900",
      letterSpacing: 2,
      textShadowColor: "#000000",
      textShadowRadius: 1,
      textShadowOffset: { width: 3, height: 3 },
    },
    case: "upper",
  },
  // neo-brutalist: black on a white block with a hard shadow
  brutal: {
    text: { color: "#000000", fontWeight: "900" },
    box: {
      backgroundColor: "#FFFFFF",
      borderColor: "#000000",
      borderWidth: 3,
      shadowColor: "#000000",
      shadowOffset: { width: 5, height: 5 },
      shadowOpacity: 1,
      shadowRadius: 0,
      elevation: 6,
    },
    case: "upper",
  },
  aura: { text: { color: "#FFFFFF", fontWeight: "600", textShadowColor: "#B79CFF", textShadowRadius: 16 }, case: "lower" },
  swiss: {
    text: { color: "#0B0B0B", fontWeight: "900", letterSpacing: -1 },
    box: { borderLeftColor: "#E8322B", borderLeftWidth: 6, paddingLeft: 8 },
  },
  // pixel sort: a pink and a cyan copy slightly off, like a glitch
  sort: {
    text: { color: "#FFFFFF", fontWeight: "900" },
    ghosts: [
      { color: PINK, x: -3, y: 0 },
      { color: CYAN, x: 3, y: 1 },
    ],
    case: "upper",
  },
  // cherry serif italics with a soft white glow
  love: {
    text: {
      color: CHERRY,
      fontFamily: SERIF_FONT,
      fontStyle: "italic",
      fontWeight: "700",
      textShadowColor: "#FFFFFF",
      textShadowRadius: 8,
    },
    case: "lower",
  },
  pixel: {
    text: {
      color: "#E9FF8C",
      fontFamily: mono,
      fontWeight: "700",
      textShadowColor: PINK,
      textShadowRadius: 0.1,
      textShadowOffset: { width: 3, height: 3 },
    },
    case: "upper",
  },
};

export function StyledText({
  style,
  text,
  size,
  align,
}: {
  style: StickerStyleId;
  text: string;
  size: number;
  align: "left" | "center" | "right";
}) {
  const look = LOOKS[style];
  const shown = look.case === "upper" ? text.toUpperCase() : look.case === "lower" ? text.toLowerCase() : text;
  const base: TextStyle = { fontSize: size, lineHeight: size * 1.2, textAlign: align };
  return (
    <View style={[styles.textBox, look.box]}>
      {look.ghosts?.map((g, i) => (
        <Text key={i} style={[base, look.text, styles.ghost, { color: g.color, left: 8 + g.x, right: 8 - g.x, top: 2 + g.y }]}>
          {shown}
        </Text>
      ))}
      <Text style={[base, look.text]}>{shown}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  textBox: {
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  ghost: {
    position: "absolute",
    opacity: 0.85,
  },
});
