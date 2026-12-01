import { Image } from "expo-image";
import { useId, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, Ellipse, Line, LinearGradient, Path, Polygon, RadialGradient, Rect, Stop } from "react-native-svg";

import { colors } from "@/constants/theme";
import { THEMES } from "@/constants/themes";
import { GirlyChatArt, girlyBgLabel, parseGirlyBg } from "@/components/chat/girly-themes";
import { BlurredStyleChatArt, parseStyleBg, styleBgLabel } from "@/components/chat/style-backgrounds";

// Chat backgrounds: 5 futuristic designs for each of the 10 app themes (50
// in all), drawn with soft gradients so they look gently blurred, plus your
// own photo (blurred). Shared by both people in the chat (043). A thin layer
// of YOUR theme's background colour on top keeps the messages easy to read.

export type BgDesign = "orbit" | "horizon" | "aurora" | "constellation" | "prism";
export const BG_DESIGNS: { id: BgDesign; label: string }[] = [
  { id: "orbit", label: "Orbit" },
  { id: "horizon", label: "Horizon" },
  { id: "aurora", label: "Aurora" },
  { id: "constellation", label: "Constellation" },
  { id: "prism", label: "Prism" },
];

type Palette = { base: string; c1: string; c2: string; c3: string; light: boolean };

// Each theme's colours for its backgrounds (theme id -> palette).
const PALETTES: Record<string, Palette> = {
  classic: { base: "#0B0B0B", c1: "#C6FF00", c2: "#3DF2FF", c3: "#2B4A00", light: false },
  "chrome-grid": { base: "#050607", c1: "#C6FF00", c2: "#D7DCE3", c3: "#5E6672", light: false },
  "aura-pitch": { base: "#F3F5F2", c1: "#1E8E5A", c2: "#B79CFF", c3: "#FFB38A", light: true },
  chrome: { base: "#0A0B0E", c1: "#E4E9F0", c2: "#8D96A3", c3: "#3DF2FF", light: false },
  acid: { base: "#000000", c1: "#C6FF00", c2: "#7FA300", c3: "#FF4FD8", light: false },
  sticker: { base: "#FFF6DE", c1: "#E0168F", c2: "#C6FF00", c3: "#3DF2FF", light: true },
  aura: { base: "#110D18", c1: "#B79CFF", c2: "#FF8AD8", c3: "#FFB38A", light: false },
  swiss: { base: "#F2F1EC", c1: "#E8322B", c2: "#111111", c3: "#9A9A92", light: true },
  sort: { base: "#050505", c1: "#FF4FD8", c2: "#C6FF00", c3: "#3DF2FF", light: false },
  "8bit": { base: "#120A24", c1: "#FF4FD8", c2: "#C6FF00", c3: "#3DF2FF", light: false },
};

export const BG_THEMES = Object.keys(PALETTES).map((id) => ({ id, name: THEMES[id]?.name ?? id }));

// "aura:orbit" -> its parts; null if it isn't one of ours.
export function parseBgKey(key: string | null | undefined): { theme: string; design: BgDesign } | null {
  const [theme, design] = (key ?? "").split(":");
  if (!PALETTES[theme] || !BG_DESIGNS.some((d) => d.id === design)) return null;
  return { theme, design: design as BgDesign };
}

export const bgLabel = (key: string) => {
  const styled = styleBgLabel(key) ?? girlyBgLabel(key);
  if (styled) return styled;
  const p = parseBgKey(key);
  if (!p) return "a new look";
  return `${BG_THEMES.find((t) => t.id === p.theme)?.name} · ${BG_DESIGNS.find((d) => d.id === p.design)?.label}`;
};

// The whole chat background: a design, a photo, or nothing (plain theme).
export function ChatBackground({ bgKey, photoUrl }: { bgKey: string | null; photoUrl?: string | null }) {
  const parsed = parseBgKey(bgKey);
  const styled = parseStyleBg(bgKey);
  const girly = parseGirlyBg(bgKey);
  if (!parsed && !styled && !girly && !photoUrl) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {photoUrl ? (
        <Image source={{ uri: photoUrl }} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={14} transition={250} />
      ) : girly ? (
        // girly wallpapers stay sharp: the pieces are small and soft already
        <GirlyChatArt themeId={girly.theme.id} variant={girly.variant} />
      ) : styled ? (
        <BlurredStyleChatArt style={styled.style} variant={styled.variant} />
      ) : parsed ? (
        <BgArt theme={parsed.theme} design={parsed.design} />
      ) : null}
      {/* a veil in my theme's colour so messages stay readable */}
      <View style={[StyleSheet.absoluteFill, styles.veil, { opacity: photoUrl ? 0.45 : styled ? 0.05 : girly ? 0 : 0.28 }]} />
    </View>
  );
}

// One design in one theme's colours. Also used small, in the picker.
export function BgArt({ theme, design }: { theme: string; design: BgDesign }) {
  const p = PALETTES[theme] ?? PALETTES.classic;
  const u = useId().replace(/[^a-zA-Z0-9]/g, ""); // unique gradient ids per drawing (web shares one page)
  return (
    <Svg style={StyleSheet.absoluteFill} viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice">
      <Defs>
        <RadialGradient id={`${u}g1`} cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor={p.c1} stopOpacity={p.light ? 0.35 : 0.45} />
          <Stop offset="1" stopColor={p.c1} stopOpacity="0" />
        </RadialGradient>
        <RadialGradient id={`${u}g2`} cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor={p.c2} stopOpacity={p.light ? 0.3 : 0.38} />
          <Stop offset="1" stopColor={p.c2} stopOpacity="0" />
        </RadialGradient>
        <RadialGradient id={`${u}g3`} cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor={p.c3} stopOpacity={p.light ? 0.35 : 0.4} />
          <Stop offset="1" stopColor={p.c3} stopOpacity="0" />
        </RadialGradient>
        <LinearGradient id={`${u}band1`} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={p.c1} stopOpacity="0" />
          <Stop offset="0.5" stopColor={p.c1} stopOpacity={p.light ? 0.28 : 0.35} />
          <Stop offset="1" stopColor={p.c2} stopOpacity="0" />
        </LinearGradient>
        <LinearGradient id={`${u}band2`} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor={p.c3} stopOpacity="0" />
          <Stop offset="0.5" stopColor={p.c3} stopOpacity={p.light ? 0.3 : 0.35} />
          <Stop offset="1" stopColor={p.c1} stopOpacity="0" />
        </LinearGradient>
        <LinearGradient id={`${u}floor`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={p.c1} stopOpacity="0" />
          <Stop offset="1" stopColor={p.c1} stopOpacity={p.light ? 0.18 : 0.22} />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={400} height={800} fill={p.base} />
      {DESIGNS[design](p, u)}
    </Svg>
  );
}

// A fixed pseudo-random sequence (the same on every phone).
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

const DESIGNS: Record<BgDesign, (p: Palette, u: string) => ReactNode> = {
  // Glowing planets with thin orbit rings.
  orbit: (p, u) => (
    <>
      <Ellipse cx={80} cy={170} rx={260} ry={260} fill={`url(#${u}g1)`} />
      <Ellipse cx={360} cy={620} rx={280} ry={280} fill={`url(#${u}g2)`} />
      <Ellipse cx={330} cy={260} rx={150} ry={150} fill={`url(#${u}g3)`} />
      {[120, 190, 260, 330].map((r, i) => (
        <Ellipse
          key={r}
          cx={200}
          cy={420}
          rx={r}
          ry={r * 0.42}
          fill="none"
          stroke={i % 2 ? p.c2 : p.c1}
          strokeWidth={1}
          opacity={0.22}
          transform={`rotate(-18 200 420)`}
        />
      ))}
      <Circle cx={200 + 190 * 0.94} cy={420 - 190 * 0.42 * 0.3} r={5} fill={p.c1} opacity={0.6} />
      <Circle cx={200 - 260 * 0.7} cy={420 + 260 * 0.42 * 0.5} r={4} fill={p.c2} opacity={0.6} />
    </>
  ),
  // A neon grid floor running to a glowing horizon.
  horizon: (p, u) => {
    const top = 470;
    const lines = [];
    for (let i = -6; i <= 6; i++) {
      lines.push(
        <Line key={`v${i}`} x1={200 + i * 12} y1={top} x2={200 + i * 110} y2={800} stroke={p.c1} strokeWidth={1} opacity={0.28} />
      );
    }
    for (let i = 1; i <= 9; i++) {
      const y = top + (800 - top) * Math.pow(i / 9, 1.9);
      lines.push(<Line key={`h${i}`} x1={0} y1={y} x2={400} y2={y} stroke={p.c1} strokeWidth={1} opacity={0.28} />);
    }
    return (
      <>
        <Ellipse cx={200} cy={top} rx={260} ry={170} fill={`url(#${u}g2)`} />
        <Circle cx={200} cy={top - 70} r={70} fill={p.c3} opacity={p.light ? 0.25 : 0.3} />
        <Rect x={0} y={top} width={400} height={800 - top} fill={`url(#${u}floor)`} />
        {lines}
        <Line x1={0} y1={top} x2={400} y2={top} stroke={p.c2} strokeWidth={1.5} opacity={0.4} />
        <Ellipse cx={60} cy={110} rx={200} ry={160} fill={`url(#${u}g1)`} />
      </>
    );
  },
  // Soft flowing light bands, like the northern lights.
  aurora: (p, u) => (
    <>
      <Path d="M-40 180 C 80 90, 200 290, 440 150 L 440 260 C 220 380, 90 200, -40 300 Z" fill={`url(#${u}band1)`} />
      <Path d="M-40 430 C 120 330, 260 540, 440 400 L 440 500 C 260 640, 120 450, -40 560 Z" fill={`url(#${u}band2)`} />
      <Path d="M-40 650 C 100 600, 240 720, 440 620 L 440 690 C 250 790, 110 680, -40 740 Z" fill={`url(#${u}band1)`} opacity={0.7} />
      <Ellipse cx={330} cy={90} rx={180} ry={140} fill={`url(#${u}g2)`} />
      <Ellipse cx={60} cy={760} rx={200} ry={150} fill={`url(#${u}g3)`} />
    </>
  ),
  // Stars joined by faint lines, over two soft glows.
  constellation: (p, u) => {
    const rnd = seeded(p.base.length * 97 + p.c1.charCodeAt(1) * 13 + p.c2.charCodeAt(2));
    const pts = Array.from({ length: 26 }, () => ({ x: 20 + rnd() * 360, y: 20 + rnd() * 760, r: 1.5 + rnd() * 2.5 }));
    return (
      <>
        <Ellipse cx={320} cy={200} rx={220} ry={200} fill={`url(#${u}g1)`} />
        <Ellipse cx={80} cy={600} rx={220} ry={220} fill={`url(#${u}g3)`} />
        {pts
          .slice(1)
          .map((pt, i) =>
            i % 3 === 2 ? null : (
              <Line key={`l${i}`} x1={pts[i].x} y1={pts[i].y} x2={pt.x} y2={pt.y} stroke={p.c2} strokeWidth={0.8} opacity={0.22} />
            )
          )}
        {pts.map((pt, i) => (
          <Circle key={`s${i}`} cx={pt.x} cy={pt.y} r={pt.r} fill={i % 4 === 0 ? p.c1 : p.c2} opacity={0.55} />
        ))}
      </>
    );
  },
  // Slanted beams of light through a prism.
  prism: (p, u) => (
    <>
      <Ellipse cx={200} cy={400} rx={300} ry={300} fill={`url(#${u}g3)`} />
      {[0, 1, 2, 3, 4].map((i) => (
        <Polygon
          key={i}
          points={`${-60 + i * 110},800 ${20 + i * 110},800 ${260 + i * 60},0 ${220 + i * 60},0`}
          fill={[p.c1, p.c2, p.c3][i % 3]}
          opacity={p.light ? 0.1 : 0.12}
        />
      ))}
      <Polygon points="200,250 290,410 110,410" fill="none" stroke={p.c1} strokeWidth={1.5} opacity={0.35} />
      <Ellipse cx={200} cy={360} rx={120} ry={120} fill={`url(#${u}g1)`} />
      <Ellipse cx={340} cy={720} rx={180} ry={140} fill={`url(#${u}g2)`} />
    </>
  ),
};

const styles = StyleSheet.create({
  veil: {
    backgroundColor: colors.background,
  },
});
