import { useId, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View, type TextStyle, type ViewStyle } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import Svg, { Defs, Ellipse, Line, LinearGradient, Path, RadialGradient, Rect, Stop } from "react-native-svg";

import { heartPath } from "@/components/stickers/styled/style-parts";

import { CHERRY, CYAN, LIME, PINK, PIXEL_FONT, SERIF_FONT, type StickerStyleId } from "@/lib/sticker-styles";

// Pitch Report filters: the normal LFG look + the 8 Gen Z styles. A filter
// is only a name saved with the snap ("stamp.filter"); every phone redraws
// it the same way: a colour wash + decorations over the photo (SVG) and a
// stamp card in that style (Views). The photo itself is never changed.

export type SnapFilterId = "normal" | "chromegrid" | "chrome" | "acid" | "sticker" | "aura" | "swiss" | "sort" | "pixel" | "love";

export const SNAP_FILTERS: { id: SnapFilterId; label: string; swatch: [string, string] }[] = [
  { id: "normal", label: "Normal", swatch: ["#0B0B0B", LIME] },
  { id: "chromegrid", label: "Chrome Grid", swatch: ["#D7DCE3", LIME] },
  { id: "chrome", label: "Chrome", swatch: ["#E8ECF1", "#8D96A3"] },
  { id: "acid", label: "Acid", swatch: ["#000000", LIME] },
  { id: "sticker", label: "Sticker", swatch: [LIME, PINK] },
  { id: "aura", label: "Aura", swatch: ["#B79CFF", "#FFB38A"] },
  { id: "swiss", label: "Swiss", swatch: ["#F2F1EC", "#E8322B"] },
  { id: "sort", label: "Sort", swatch: [PINK, CYAN] },
  { id: "pixel", label: "8-Bit", swatch: ["#3D1A66", PINK] },
  { id: "love", label: "Love", swatch: ["#F6D6DC", CHERRY] },
];

// Old snaps (and unknown names) fall back to Normal.
export const toFilter = (id: string | undefined | null): SnapFilterId =>
  SNAP_FILTERS.some((f) => f.id === id) ? (id as SnapFilterId) : "normal";

type StampText = { turf: string | null; line: string; timer: string };

type Props = {
  filter: SnapFilterId;
  text: StampText;
  big?: boolean; // full screen (camera / viewer) = larger stamp
  stampBottom?: number; // room for buttons under the stamp
};

// Everything drawn on top of the photo. Fills its parent.
export function SnapOverlay({ filter, text, big, stampBottom }: Props) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Wash filter={filter} />
      <Stamp filter={filter} text={text} big={big} bottom={stampBottom} />
    </View>
  );
}

// A story Style used as a filter: the same wash, laid over a story photo / video.
// ("brutal" is the Sticker style, called "sticker" among the snap filters.)
export const styleToFilter = (style: StickerStyleId): SnapFilterId => (style === "brutal" ? "sticker" : style);
export function StyleWash({ style }: { style: StickerStyleId }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Wash filter={styleToFilter(style)} />
    </View>
  );
}

// ---------- the wash + decorations (one SVG, stretched to any size) ----------
const W = 100;
const H = 130;

function Wash({ filter }: { filter: SnapFilterId }) {
  const u = useId().replace(/[^a-zA-Z0-9]/g, ""); // unique gradient ids per snap
  if (filter === "normal") return null;
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
      <Defs>
        <LinearGradient id={`${u}chrome`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FFFFFF" />
          <Stop offset="0.35" stopColor="#8D96A3" />
          <Stop offset="0.55" stopColor="#F4F6F9" />
          <Stop offset="1" stopColor="#5E6672" />
        </LinearGradient>
        <LinearGradient id={`${u}floor`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={LIME} stopOpacity="0" />
          <Stop offset="1" stopColor={LIME} stopOpacity="0.28" />
        </LinearGradient>
        <RadialGradient id={`${u}auraPink`} cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor="#FF8AD8" stopOpacity="0.55" />
          <Stop offset="1" stopColor="#FF8AD8" stopOpacity="0" />
        </RadialGradient>
        <RadialGradient id={`${u}auraViolet`} cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor="#8F6BFF" stopOpacity="0.55" />
          <Stop offset="1" stopColor="#8F6BFF" stopOpacity="0" />
        </RadialGradient>
        <RadialGradient id={`${u}rose`} cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor="#FF9EB5" stopOpacity="0.6" />
          <Stop offset="1" stopColor="#FF9EB5" stopOpacity="0" />
        </RadialGradient>
        <RadialGradient id={`${u}auraPeach`} cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor="#FFB38A" stopOpacity="0.5" />
          <Stop offset="1" stopColor="#FFB38A" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      {WASH[filter](u)}
    </Svg>
  );
}

// Perspective floor lines converging on a horizon (Chrome Grid).
function gridFloor(color: string, opacity: number) {
  const top = 82;
  const lines = [];
  for (let i = 0; i <= 10; i++) {
    const x = i * 10;
    lines.push(
      <Line key={`v${i}`} x1={50 + (x - 50) * 0.15} y1={top} x2={x * 2 - 50} y2={H} stroke={color} strokeWidth={0.35} opacity={opacity} />
    );
  }
  for (let i = 0; i < 7; i++) {
    const y = top + (H - top) * Math.pow(i / 6, 1.8);
    lines.push(<Line key={`h${i}`} x1={0} y1={y} x2={W} y2={y} stroke={color} strokeWidth={0.35} opacity={opacity} />);
  }
  return lines;
}

// A fixed "random" pattern, the same on every phone.
const STREAKS = Array.from({ length: 20 }, (_, i) => ({ x: i * 5, h: 8 + ((i * 37 + 11) % 41), c: [PINK, LIME, CYAN][(i * 7) % 3] }));

const WASH: Record<Exclude<SnapFilterId, "normal">, (u: string) => ReactNode> = {
  chromegrid: (u) => (
    <>
      <Rect x={0} y={60} width={W} height={H - 60} fill={`url(#${u}floor)`} />
      {gridFloor(LIME, 0.6)}
      <Rect x={1.2} y={1} width={W - 2.4} height={H - 2} rx={4} fill="none" stroke={`url(#${u}chrome)`} strokeWidth={2} />
    </>
  ),
  chrome: (u) => (
    <>
      <Rect x={0} y={0} width={W} height={H} fill={`url(#${u}chrome)`} opacity={0.2} />
      <Rect x={1.6} y={1.3} width={W - 3.2} height={H - 2.6} rx={7} fill="none" stroke={`url(#${u}chrome)`} strokeWidth={3} />
    </>
  ),
  acid: (u) => (
    <>
      <Rect x={0} y={0} width={W} height={H} fill={LIME} opacity={0.14} />
      {Array.from({ length: 9 }, (_, i) => (
        <Line key={`v${i}`} x1={(i + 1) * 10} y1={0} x2={(i + 1) * 10} y2={H} stroke={LIME} strokeWidth={0.3} opacity={0.45} />
      ))}
      {Array.from({ length: 12 }, (_, i) => (
        <Line key={`h${i}`} x1={0} y1={(i + 1) * 10} x2={W} y2={(i + 1) * 10} stroke={LIME} strokeWidth={0.3} opacity={0.45} />
      ))}
      <Rect x={2} y={2} width={W - 4} height={H - 4} fill="none" stroke={LIME} strokeWidth={0.8} />
    </>
  ),
  sticker: (u) => (
    <>
      <Rect x={1.5} y={1.2} width={W - 3} height={H - 2.4} rx={3} fill="none" stroke="#0B0B0B" strokeWidth={3} />
      <Rect x={74} y={6} width={20} height={9} rx={1} fill={PINK} stroke="#0B0B0B" strokeWidth={1} transform="rotate(8 84 10)" />
    </>
  ),
  aura: (u) => (
    <>
      <Ellipse cx={8} cy={10} rx={55} ry={45} fill={`url(#${u}auraPink)`} />
      <Ellipse cx={100} cy={120} rx={60} ry={50} fill={`url(#${u}auraViolet)`} />
      <Ellipse cx={95} cy={35} rx={40} ry={30} fill={`url(#${u}auraPeach)`} />
    </>
  ),
  swiss: (u) => (
    <>
      <Rect x={0} y={0} width={34} height={11} fill="#E8322B" />
      <Line x1={0} y1={14} x2={W} y2={14} stroke="#FFFFFF" strokeWidth={0.5} />
      <Line x1={66} y1={0} x2={66} y2={14} stroke="#FFFFFF" strokeWidth={0.5} />
    </>
  ),
  sort: (u) => (
    <>
      {STREAKS.map((s) => (
        <Rect key={s.x} x={s.x} y={0} width={5} height={s.h} fill={s.c} opacity={0.38} />
      ))}
      <Rect x={0} y={70} width={W} height={1.5} fill={CYAN} opacity={0.45} />
      <Rect x={20} y={74} width={60} height={0.8} fill={PINK} opacity={0.5} />
    </>
  ),
  // Love: a blush tint, rosy corners, a thin cream inner border and a few small hearts
  love: (u) => (
    <>
      <Rect x={0} y={0} width={W} height={H} fill="#FFC9D6" opacity={0.16} />
      <Ellipse cx={0} cy={0} rx={60} ry={50} fill={`url(#${u}rose)`} />
      <Ellipse cx={W} cy={H} rx={60} ry={50} fill={`url(#${u}rose)`} />
      <Rect x={3} y={3} width={W - 6} height={H - 6} rx={4} fill="none" stroke="#FFF6F7" strokeWidth={0.6} />
      <Path d={heartPath(86, 11, 3.4)} fill="none" stroke={CHERRY} strokeWidth={0.7} />
      <Path d={heartPath(93, 17.5, 2)} fill={CHERRY} />
      <Path d={heartPath(9, 119, 2.8)} fill="none" stroke="#FFFFFF" strokeWidth={0.7} />
    </>
  ),
  pixel: (u) => (
    <>
      <Rect x={0} y={0} width={W} height={H} fill="#3D1A66" opacity={0.22} />
      {Array.from({ length: 65 }, (_, i) => (
        <Rect key={i} x={0} y={i * 2} width={W} height={0.6} fill="#000000" opacity={0.22} />
      ))}
      {/* stepped "pixel" corners */}
      {[0, 1, 2].map((k) => (
        <Rect key={`tl${k}`} x={0} y={0} width={9 - k * 3} height={(k + 1) * 3} fill={PINK} />
      ))}
      {[0, 1, 2].map((k) => (
        <Rect key={`tr${k}`} x={W - (9 - k * 3)} y={0} width={9 - k * 3} height={(k + 1) * 3} fill={PINK} />
      ))}
    </>
  ),
};

// ---------- the stamp card ----------
type StampLook = {
  kicker: string;
  card: ViewStyle;
  kickerStyle: TextStyle;
  turf: TextStyle;
  line: TextStyle;
  timer: TextStyle;
  shadow?: boolean; // neo-brutalist offset shadow
};

const mono: TextStyle = { fontFamily: PIXEL_FONT };

const LOOKS: Record<SnapFilterId, StampLook> = {
  normal: {
    kicker: "PITCH REPORT",
    card: { backgroundColor: "rgba(11,11,11,0.72)", borderColor: LIME, borderWidth: 1.5, borderRadius: 12 },
    kickerStyle: { color: LIME, letterSpacing: 2 },
    turf: { color: "#FFFFFF" },
    line: { color: "#FFFFFF" },
    timer: { color: LIME },
  },
  chromegrid: {
    kicker: "PITCH REPORT",
    card: { backgroundColor: "rgba(11,11,11,0.78)", borderColor: "#D7DCE3", borderWidth: 2, borderRadius: 14 },
    kickerStyle: { color: LIME, letterSpacing: 3, fontStyle: "italic" },
    turf: { color: "#F4F6F9", fontStyle: "italic" },
    line: { color: "#D7DCE3" },
    timer: { color: LIME },
  },
  chrome: {
    kicker: "PITCH REPORT",
    card: { backgroundColor: "rgba(232,236,241,0.93)", borderColor: "#8D96A3", borderWidth: 2, borderRadius: 22 },
    kickerStyle: { color: "#0B0B0B", letterSpacing: 3, fontStyle: "italic" },
    turf: { color: "#0B0B0B", fontStyle: "italic" },
    line: { color: "#2A2F37" },
    timer: { color: "#4A5260" },
  },
  acid: {
    kicker: "PITCH REPORT",
    card: { backgroundColor: "#000000", borderColor: LIME, borderWidth: 2, borderRadius: 0 },
    kickerStyle: { color: "#000000", backgroundColor: LIME, alignSelf: "flex-start", paddingHorizontal: 4, letterSpacing: 2 },
    turf: { color: LIME, textTransform: "uppercase" },
    line: { color: LIME },
    timer: { color: "#FFFFFF" },
  },
  sticker: {
    kicker: "PITCH REPORT!!",
    card: { backgroundColor: LIME, borderColor: "#0B0B0B", borderWidth: 3, borderRadius: 6 },
    kickerStyle: { color: "#0B0B0B", backgroundColor: PINK, alignSelf: "flex-start", paddingHorizontal: 4 },
    turf: { color: "#0B0B0B" },
    line: { color: "#0B0B0B" },
    timer: { color: "#0B0B0B" },
    shadow: true,
  },
  aura: {
    kicker: "pitch report ✦",
    card: { backgroundColor: "rgba(255,255,255,0.8)", borderRadius: 24 },
    kickerStyle: { color: "#7A5CFF", letterSpacing: 1 },
    turf: { color: "#2B2140" },
    line: { color: "#4A3F63" },
    timer: { color: "#C2588F" },
  },
  swiss: {
    kicker: "PITCH REPORT",
    card: { backgroundColor: "#F2F1EC", borderLeftColor: "#E8322B", borderLeftWidth: 8, borderRadius: 0 },
    kickerStyle: { color: "#E8322B", letterSpacing: 1 },
    turf: { color: "#0B0B0B", textTransform: "uppercase", letterSpacing: -0.3 },
    line: { color: "#0B0B0B" },
    timer: { color: "#5A5A55" },
  },
  sort: {
    kicker: "PITCH_REPORT",
    card: {
      backgroundColor: "rgba(11,11,11,0.82)",
      borderTopColor: PINK,
      borderTopWidth: 3,
      borderBottomColor: CYAN,
      borderBottomWidth: 3,
      borderRadius: 0,
    },
    kickerStyle: { ...mono, color: PINK, letterSpacing: 2 },
    turf: { color: "#FFFFFF" },
    line: { ...mono, color: "#EDEDED" },
    timer: { ...mono, color: CYAN },
  },
  love: {
    kicker: "pitch report ♡",
    card: { backgroundColor: "rgba(255,246,247,0.93)", borderColor: CHERRY, borderWidth: 1.5, borderRadius: 20 },
    kickerStyle: { color: CHERRY, fontFamily: SERIF_FONT, fontStyle: "italic", letterSpacing: 1 },
    turf: { color: "#5A1424", fontFamily: SERIF_FONT, fontStyle: "italic" },
    line: { color: "#7A3442" },
    timer: { color: CHERRY },
  },
  pixel: {
    kicker: "> PITCH REPORT",
    card: { backgroundColor: "#3D1A66", borderColor: PINK, borderWidth: 3, borderRadius: 0 },
    kickerStyle: { ...mono, color: "#E9FF8C" },
    turf: { ...mono, color: "#FFFFFF" },
    line: { ...mono, color: "#FFFFFF" },
    timer: { ...mono, color: CYAN },
  },
};

function Stamp({ filter, text, big, bottom }: { filter: SnapFilterId; text: StampText; big?: boolean; bottom?: number }) {
  const look = LOOKS[filter];
  const k = big ? 1.3 : 1;
  const pad = big ? 14 : 8;
  const place: ViewStyle = { position: "absolute", left: pad, right: pad, bottom: bottom ?? pad };
  const tilt: ViewStyle = filter === "sticker" ? { transform: [{ rotate: "-2deg" }] } : {};
  return (
    <View style={[place, tilt]}>
      {look.shadow ? <View style={[StyleSheet.absoluteFill, styles.shadow, { borderRadius: look.card.borderRadius }]} /> : null}
      <View style={[styles.card, { padding: big ? 12 : 8 }, look.card]}>
        <Text style={[styles.kicker, { fontSize: 10 * k }, look.kickerStyle]}>{look.kicker}</Text>
        {text.turf ? (
          <Text style={[styles.turf, { fontSize: 13 * k }, look.turf]} numberOfLines={1}>
            📍 {text.turf}
          </Text>
        ) : null}
        <Text style={[styles.line, { fontSize: 11 * k }, look.line]} numberOfLines={1}>
          {text.line}
        </Text>
        <Text style={[styles.timer, { fontSize: 10 * k }, look.timer]}>{text.timer}</Text>
      </View>
    </View>
  );
}

// ---------- the filter bar (camera) ----------
export function SnapFilterBar({ value, onChange }: { value: SnapFilterId; onChange: (f: SnapFilterId) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.bar}>
      {SNAP_FILTERS.map((f) => {
        const on = f.id === value;
        return (
          <Pressable
            key={f.id}
            onPress={() => onChange(f.id)}
            style={[styles.chip, on && styles.chipOn]}
            accessibilityLabel={`${f.label} filter`}
          >
            <View style={styles.swatch}>
              <View style={[styles.half, { backgroundColor: f.swatch[0] }]} />
              <View style={[styles.half, { backgroundColor: f.swatch[1] }]} />
            </View>
            <Text style={[styles.chipText, on && styles.chipTextOn]}>{f.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

// Fades a new filter in over the photo when you switch (keyed by filter).
export function SnapOverlaySwitch(props: Props) {
  return (
    <Animated.View key={props.filter} entering={FadeIn.duration(220)} style={StyleSheet.absoluteFill} pointerEvents="none">
      <SnapOverlay {...props} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 1,
  },
  shadow: {
    backgroundColor: "#0B0B0B",
    transform: [{ translateX: 5 }, { translateY: 5 }],
  },
  kicker: {
    fontWeight: "900",
  },
  turf: {
    fontWeight: "900",
  },
  line: {
    fontWeight: "700",
  },
  timer: {
    fontWeight: "800",
  },
  bar: {
    gap: 8,
    paddingHorizontal: 16,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.55)",
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.25)",
  },
  chipOn: {
    borderColor: LIME,
    backgroundColor: "rgba(0,0,0,0.8)",
  },
  swatch: {
    width: 16,
    height: 16,
    borderRadius: 8,
    overflow: "hidden",
    flexDirection: "row",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.6)",
  },
  half: {
    flex: 1,
  },
  chipText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 12,
  },
  chipTextOn: {
    color: LIME,
    fontWeight: "900",
  },
});
