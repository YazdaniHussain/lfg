import type { ReactNode } from "react";
import { StyleSheet } from "react-native";
import Svg, { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, Rect, Stop } from "react-native-svg";

import { Bow, heartPath, sparkle } from "@/components/stickers/styled/style-parts";
import { seededRandom } from "@/lib/sticker-art";

// The "Girly ♡" chat themes: Pinterest-style wallpapers made of tiny cute
// pieces (Cupid's arrows, winged hearts, love letters, bows, pearls,
// strawberries, daisies, butterflies, clouds, rainbows, shells, cherries...)
// on soft pastel paper. The same pieces also land on the message bubbles as
// stickers (bubble-decor.tsx), and each theme colours the bubbles, the top
// bar and the message bar. Saved like the style backgrounds: "cupid:s3".

// ---------- the cute pieces (each drawn in a 100 x 100 box) ----------
export type Palette = { a: string; b: string; c: string; w: string };
type Motif = (p: Palette) => ReactNode;

const star5 = (cx: number, cy: number, r: number) => {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const ang = (Math.PI * i) / 5 - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.45;
    pts.push(`${cx + Math.cos(ang) * rr},${cy + Math.sin(ang) * rr}`);
  }
  return `M ${pts.join(" L ")} Z`;
};

const M: Record<string, Motif> = {
  heart: (p) => <Path d={heartPath(50, 54, 34)} fill={p.a} />,
  heartLine: (p) => <Path d={heartPath(50, 54, 32)} fill="none" stroke={p.a} strokeWidth={6} />,
  // Cupid's arrow through a heart
  arrowHeart: (p) => (
    <G>
      <Line x1={10} y1={84} x2={88} y2={18} stroke={p.b} strokeWidth={4.5} strokeLinecap="round" />
      <Path d={heartPath(50, 54, 28)} fill={p.a} />
      <Path d="M 96 10 L 74 16 L 89 32 Z" fill={p.b} />
      <Path d="M 10 84 L 4 70 M 10 84 L 24 90 M 17 78 L 11 64 M 17 78 L 31 84" stroke={p.b} strokeWidth={3.5} strokeLinecap="round" />
    </G>
  ),
  // a heart with little angel wings
  wingHeart: (p) => (
    <G>
      {[undefined, "translate(100 0) scale(-1 1)"].map((t, i) => (
        <Path
          key={i}
          transform={t}
          d="M 34 48 C 14 26 -2 38 4 52 C 10 50 14 56 9 62 C 18 60 22 66 19 73 C 28 67 34 62 37 56 Z"
          fill={p.w}
          stroke={p.b}
          strokeWidth={2.5}
        />
      ))}
      <Path d={heartPath(50, 56, 22)} fill={p.a} />
    </G>
  ),
  // a love letter with a heart seal
  letter: (p) => (
    <G>
      <Rect x={14} y={28} width={72} height={48} rx={5} fill={p.w} stroke={p.b} strokeWidth={3} />
      <Path d="M 15 30 L 50 58 L 85 30" stroke={p.b} strokeWidth={3} fill="none" strokeLinejoin="round" />
      <Path d={heartPath(50, 58, 10)} fill={p.a} />
    </G>
  ),
  // Cupid's bow and arrow
  archery: (p) => (
    <G>
      <Path d="M 30 10 Q 74 50 30 90" stroke={p.b} strokeWidth={5} fill="none" strokeLinecap="round" />
      <Line x1={30} y1={10} x2={30} y2={90} stroke={p.b} strokeWidth={1.5} />
      <Line x1={20} y1={50} x2={84} y2={50} stroke={p.a} strokeWidth={4} />
      <Path d={heartPath(88, 50, 8)} fill={p.a} transform="rotate(-90 88 50)" />
      <Path d="M 20 50 L 12 42 M 20 50 L 12 58 M 26 50 L 18 42 M 26 50 L 18 58" stroke={p.a} strokeWidth={3} strokeLinecap="round" />
    </G>
  ),
  bow: (p) => <Bow cx={50} cy={42} s={0.72} color={p.a} />,
  bowLight: (p) => <Bow cx={50} cy={42} s={0.72} color={p.c} />,
  // a string of pearls
  pearls: (p) => (
    <G>
      {Array.from({ length: 7 }, (_, i) => {
        const x = 12 + i * 12.6;
        const y = 36 + Math.sin((i / 6) * Math.PI) * 28;
        return (
          <G key={i}>
            <Circle cx={x} cy={y} r={7} fill={p.w} stroke={p.b} strokeWidth={1.5} />
            <Circle cx={x - 2.2} cy={y - 2.2} r={2} fill="#FFFFFF" />
          </G>
        );
      })}
    </G>
  ),
  sparkle: (p) => (
    <G>
      <Path d={sparkle(46, 54, 36)} fill={p.w} />
      <Path d={sparkle(82, 18, 12)} fill={p.a} />
    </G>
  ),
  strawberry: (p) => (
    <G>
      <Path d="M 50 92 C 22 80 14 50 22 37 C 32 27 68 27 78 37 C 86 50 78 80 50 92 Z" fill={p.a} />
      {[
        [36, 48],
        [50, 44],
        [64, 48],
        [42, 62],
        [58, 62],
        [50, 76],
      ].map(([x, y], i) => (
        <Ellipse key={i} cx={x} cy={y} rx={2} ry={3} fill="#FFE08A" />
      ))}
      <Path d="M 28 36 L 38 22 L 50 32 L 62 20 L 72 36 Q 50 44 28 36 Z" fill="#5DBB63" />
    </G>
  ),
  daisy: (p) => (
    <G>
      {Array.from({ length: 8 }, (_, i) => (
        <Ellipse key={i} cx={50} cy={28} rx={9} ry={20} fill={p.w} stroke={p.b} strokeWidth={1} transform={`rotate(${i * 45} 50 50)`} />
      ))}
      <Circle cx={50} cy={50} r={12} fill="#FFD23F" />
    </G>
  ),
  butterfly: (p) => (
    <G>
      {[undefined, "translate(100 0) scale(-1 1)"].map((t, i) => (
        <G key={i} transform={t}>
          <Ellipse cx={32} cy={36} rx={19} ry={23} fill={p.a} transform="rotate(-25 32 36)" />
          <Ellipse cx={36} cy={67} rx={12} ry={15} fill={p.b} transform="rotate(25 36 67)" />
          <Circle cx={28} cy={33} r={4} fill={p.w} />
        </G>
      ))}
      <Rect x={47} y={30} width={6} height={44} rx={3} fill="#5B4A8A" />
      <Path d="M 49 31 Q 42 16 36 14 M 51 31 Q 58 16 64 14" stroke="#5B4A8A" strokeWidth={2} fill="none" strokeLinecap="round" />
    </G>
  ),
  // a smiley cloud
  cloud: (p) => (
    <G>
      <Circle cx={32} cy={58} r={18} fill={p.w} />
      <Circle cx={54} cy={46} r={23} fill={p.w} />
      <Circle cx={73} cy={60} r={16} fill={p.w} />
      <Rect x={32} y={56} width={42} height={20} fill={p.w} />
      <Circle cx={46} cy={56} r={2.6} fill="#3A3A5A" />
      <Circle cx={62} cy={56} r={2.6} fill="#3A3A5A" />
      <Ellipse cx={40} cy={63} rx={4} ry={2.4} fill={p.a} opacity={0.8} />
      <Ellipse cx={68} cy={63} rx={4} ry={2.4} fill={p.a} opacity={0.8} />
      <Path d="M 50 61 Q 54 65 58 61" stroke="#3A3A5A" strokeWidth={2} fill="none" strokeLinecap="round" />
    </G>
  ),
  star: (p) => <Path d={star5(50, 52, 40)} fill={p.c} stroke={p.w} strokeWidth={3} strokeLinejoin="round" />,
  rainbow: (p) => (
    <G>
      {[
        [36, p.a],
        [27, p.c],
        [18, p.b],
      ].map(([r, c], i) => (
        <Path key={i} d={`M ${50 - Number(r)} 72 A ${r} ${r} 0 0 1 ${50 + Number(r)} 72`} stroke={String(c)} strokeWidth={8} fill="none" />
      ))}
      <Circle cx={14} cy={74} r={8} fill={p.w} />
      <Circle cx={86} cy={74} r={8} fill={p.w} />
    </G>
  ),
  shell: (p) => (
    <G>
      <Path d="M 50 86 L 14 46 Q 50 2 86 46 Z" fill={p.a} />
      {[-30, -15, 0, 15, 30].map((dx, i) => (
        <Line key={i} x1={50} y1={84} x2={50 + dx} y2={18 + Math.abs(dx) * 0.6} stroke={p.w} strokeWidth={2.5} />
      ))}
      <Path d="M 40 86 L 60 86 L 54 94 L 46 94 Z" fill={p.b} />
    </G>
  ),
  bubbles: (p) => (
    <G fill="none" stroke={p.w} strokeWidth={3}>
      <Circle cx={36} cy={60} r={20} />
      <Circle cx={70} cy={34} r={12} />
      <Circle cx={72} cy={72} r={7} />
    </G>
  ),
  cherry: (p) => (
    <G>
      <Path d="M 32 66 Q 42 30 66 12 Q 58 40 68 64" stroke={p.c} strokeWidth={4} fill="none" strokeLinecap="round" />
      <Circle cx={30} cy={72} r={16} fill={p.a} />
      <Circle cx={68} cy={70} r={16} fill={p.a} />
      <Circle cx={25} cy={66} r={4} fill="#FFFFFF" opacity={0.6} />
      <Circle cx={63} cy={64} r={4} fill="#FFFFFF" opacity={0.6} />
    </G>
  ),
};

// ---------- the themes ----------
type Bubble = { bg: string; text: string; border?: string };
export type BarTheme = {
  bg: string; // top bar + message bar
  fg: string; // names, icons, typed text
  muted: string; // @username, placeholder
  accent: string; // + and send
  onAccent: string;
  field: string; // the text box
  border: string;
  light: boolean; // light bar = dark status bar text
};

type GirlyTheme = {
  id: string;
  label: string;
  paper: [string, string]; // day background, top to bottom
  night: [string, string]; // the Night version
  palette: Palette;
  motifs: (keyof typeof M)[];
  extra?: "lace" | "gingham" | "glitter" | "clouds";
  extraColor?: string;
  mine: Bubble;
  theirs: Bubble;
  bar: Omit<BarTheme, "light">;
};

export const GIRLY_THEMES: GirlyTheme[] = [
  {
    id: "cupid",
    label: "Cupid",
    paper: ["#FFE4EC", "#FFD6CC"],
    night: ["#2A0E1E", "#4A1530"],
    palette: { a: "#E8457A", b: "#B3122E", c: "#FFB3C7", w: "#FFFFFF" },
    motifs: ["arrowHeart", "wingHeart", "letter", "archery", "heart", "sparkle"],
    extra: "clouds",
    mine: { bg: "#E8457A", text: "#FFFFFF" },
    theirs: { bg: "#FFFFFF", text: "#7A1838", border: "#F5B5C8" },
    bar: { bg: "#FFE9EF", fg: "#7A1838", muted: "#B76A84", accent: "#E8457A", onAccent: "#FFFFFF", field: "#FFFFFF", border: "#F5B5C8" },
  },
  {
    id: "coquette",
    label: "Coquette",
    paper: ["#FBEAEF", "#F6D5DF"],
    night: ["#2B1720", "#47263A"],
    palette: { a: "#E58FA8", b: "#C26A86", c: "#FFFFFF", w: "#FFF8FA" },
    motifs: ["bow", "pearls", "heartLine", "bowLight", "sparkle"],
    extra: "lace",
    extraColor: "#FFFFFF",
    mine: { bg: "#E58FA8", text: "#FFFFFF" },
    theirs: { bg: "#FFF8FA", text: "#7A3A50", border: "#F0C2D0" },
    bar: { bg: "#FCEFF3", fg: "#7A3A50", muted: "#B07D90", accent: "#E58FA8", onAccent: "#FFFFFF", field: "#FFFFFF", border: "#F0C2D0" },
  },
  {
    id: "strawberry",
    label: "Strawberry",
    paper: ["#FFF6EE", "#FFE9E4"],
    night: ["#2A1216", "#4A1E26"],
    palette: { a: "#F0506E", b: "#E68CA0", c: "#FFFFFF", w: "#FFFFFF" },
    motifs: ["strawberry", "daisy", "heart", "strawberry", "sparkle"],
    extra: "gingham",
    extraColor: "#F7B6C4",
    mine: { bg: "#F0506E", text: "#FFFFFF" },
    theirs: { bg: "#FFFFFF", text: "#7A2E3E", border: "#F7B6C4" },
    bar: { bg: "#FFF1EE", fg: "#7A2E3E", muted: "#B67784", accent: "#F0506E", onAccent: "#FFFFFF", field: "#FFFFFF", border: "#F7B6C4" },
  },
  {
    id: "butterfly",
    label: "Butterfly",
    paper: ["#E9DEFF", "#D8ECFF"],
    night: ["#1A1433", "#2A2350"],
    palette: { a: "#B79CFF", b: "#8EC5FF", c: "#FFB3E1", w: "#FFFFFF" },
    motifs: ["butterfly", "sparkle", "star", "butterfly", "heartLine"],
    extra: "glitter",
    extraColor: "#FFFFFF",
    mine: { bg: "#9C7BFF", text: "#FFFFFF" },
    theirs: { bg: "#FFFFFF", text: "#4A3A78", border: "#CDBBFF" },
    bar: { bg: "#EFE7FF", fg: "#4A3A78", muted: "#8A7DB0", accent: "#9C7BFF", onAccent: "#FFFFFF", field: "#FFFFFF", border: "#CDBBFF" },
  },
  {
    id: "cloud",
    label: "Cloud",
    paper: ["#D4EBFF", "#FFE3F0"],
    night: ["#0F1E3A", "#2A2350"],
    palette: { a: "#FFB3D1", b: "#9FD3FF", c: "#FFE48A", w: "#FFFFFF" },
    motifs: ["cloud", "star", "rainbow", "heart", "sparkle"],
    mine: { bg: "#7FBFFF", text: "#FFFFFF" },
    theirs: { bg: "#FFFFFF", text: "#3A5878", border: "#BFE0FF" },
    bar: { bg: "#E6F3FF", fg: "#3A5878", muted: "#7E9AB6", accent: "#7FBFFF", onAccent: "#FFFFFF", field: "#FFFFFF", border: "#BFE0FF" },
  },
  {
    id: "hotpink",
    label: "Hot Pink",
    paper: ["#FF4FA3", "#FF8CC6"],
    night: ["#2A0418", "#5A0A36"],
    palette: { a: "#FFFFFF", b: "#FFE1F0", c: "#FFD23F", w: "#FFFFFF" },
    motifs: ["star", "heart", "sparkle", "bow", "heartLine"],
    extra: "glitter",
    extraColor: "#FFFFFF",
    mine: { bg: "#FFFFFF", text: "#E0177F" },
    theirs: { bg: "#C2126B", text: "#FFFFFF", border: "#FFFFFF" },
    bar: { bg: "#FF3E98", fg: "#FFFFFF", muted: "#FFD1E8", accent: "#FFFFFF", onAccent: "#E0177F", field: "#FF6BB3", border: "#FFFFFF" },
  },
  {
    id: "mermaid",
    label: "Mermaid",
    paper: ["#CFF6F1", "#E8DAFF"],
    night: ["#0D2A33", "#2A1F4A"],
    palette: { a: "#8FD8D2", b: "#C9A8FF", c: "#FFC9E3", w: "#FFFFFF" },
    motifs: ["shell", "pearls", "bubbles", "star", "sparkle"],
    mine: { bg: "#6CC9C1", text: "#FFFFFF" },
    theirs: { bg: "#FFFFFF", text: "#3A5A66", border: "#BDE9E4" },
    bar: { bg: "#E3F8F5", fg: "#3A5A66", muted: "#7FA3AB", accent: "#6CC9C1", onAccent: "#FFFFFF", field: "#FFFFFF", border: "#BDE9E4" },
  },
  {
    id: "cherry",
    label: "Cherry",
    paper: ["#FFF8F0", "#FBEDE4"],
    night: ["#1F0A0E", "#3A1218"],
    palette: { a: "#C8102E", b: "#E8A0A8", c: "#4E6B2A", w: "#FFFFFF" },
    motifs: ["cherry", "heart", "bow", "heartLine", "cherry"],
    extra: "gingham",
    extraColor: "#E8A0A8",
    mine: { bg: "#C8102E", text: "#FFFFFF" },
    theirs: { bg: "#FFFFFF", text: "#6A1020", border: "#F0C0C6" },
    bar: { bg: "#FFF3EC", fg: "#6A1020", muted: "#A86A72", accent: "#C8102E", onAccent: "#FFFFFF", field: "#FFFFFF", border: "#F0C0C6" },
  },
];

export const GIRLY_VARIANTS = [
  { id: "s1", label: "Classic" },
  { id: "s2", label: "Big" },
  { id: "s3", label: "Mini" },
  { id: "s4", label: "Scatter" },
  { id: "s5", label: "Night" },
] as const;
type GirlyVariant = (typeof GIRLY_VARIANTS)[number]["id"];

export function parseGirlyBg(key: string | null | undefined): { theme: GirlyTheme; variant: GirlyVariant } | null {
  const [id, variant] = (key ?? "").split(":");
  const theme = GIRLY_THEMES.find((t) => t.id === id);
  if (!theme || !GIRLY_VARIANTS.some((v) => v.id === variant)) return null;
  return { theme, variant: variant as GirlyVariant };
}

export const girlyBgLabel = (key: string) => {
  const p = parseGirlyBg(key);
  return p ? `${p.theme.label} · ${GIRLY_VARIANTS.find((v) => v.id === p.variant)?.label}` : null;
};

// The bubble colours, the bar colours and the bubble stickers of a girly background.
export function girlyLook(key: string | null | undefined) {
  const p = parseGirlyBg(key);
  if (!p) return null;
  const t = p.theme;
  const night = p.variant === "s5";
  const bar: BarTheme = night
    ? {
        bg: t.night[0],
        fg: "#FFFFFF",
        muted: "rgba(255,255,255,0.6)",
        accent: t.mine.bg,
        onAccent: t.mine.text,
        field: "rgba(255,255,255,0.1)",
        border: "rgba(255,255,255,0.2)",
        light: false,
      }
    : { ...t.bar, light: t.id !== "hotpink" };
  return {
    mine: t.mine,
    theirs: night ? { bg: "rgba(255,255,255,0.12)", text: "#FFFFFF", border: t.palette.a } : t.theirs,
    bar,
    pieces: t.motifs.map((m) => () => M[m](t.palette)),
    decorKey: `girly:${t.id}`,
  };
}

// ---------- the wallpaper ----------
const W = 1080;
const H = 1920;

function Extra({ theme, night }: { theme: GirlyTheme; night: boolean }) {
  const c = theme.extraColor ?? "#FFFFFF";
  if (theme.extra === "gingham") {
    const out: ReactNode[] = [];
    for (let i = 0; i < W / 60; i++)
      out.push(<Rect key={`v${i}`} x={i * 120} y={0} width={60} height={H} fill={c} opacity={night ? 0.08 : 0.22} />);
    for (let i = 0; i < H / 60; i++)
      out.push(<Rect key={`h${i}`} x={0} y={i * 120} width={W} height={60} fill={c} opacity={night ? 0.08 : 0.22} />);
    return <G>{out}</G>;
  }
  if (theme.extra === "lace") {
    // a scalloped lace edge at the top and bottom, with little holes
    const row = (y: number, flip: boolean) =>
      Array.from({ length: 19 }, (_, i) => (
        <G key={`${y}-${i}`}>
          <Circle cx={i * 60} cy={y} r={34} fill={c} opacity={night ? 0.18 : 0.9} />
          <Circle cx={i * 60} cy={y + (flip ? -14 : 14)} r={5} fill={theme.palette.b} opacity={0.35} />
        </G>
      ));
    return (
      <G>
        <Rect x={0} y={0} width={W} height={40} fill={c} opacity={night ? 0.18 : 0.9} />
        {row(40, false)}
        <Rect x={0} y={H - 40} width={W} height={40} fill={c} opacity={night ? 0.18 : 0.9} />
        {row(H - 40, true)}
      </G>
    );
  }
  if (theme.extra === "glitter") {
    const rand = seededRandom(`glitter:${theme.id}`);
    return (
      <G>
        {Array.from({ length: 260 }, (_, i) => (
          <Circle key={i} cx={rand() * W} cy={rand() * H} r={1.5 + rand() * 3} fill={c} opacity={0.25 + rand() * 0.5} />
        ))}
      </G>
    );
  }
  if (theme.extra === "clouds") {
    return (
      <G fill="#FFFFFF" opacity={night ? 0.06 : 0.55}>
        {[
          [160, 300],
          [860, 760],
          [240, 1300],
          [900, 1700],
        ].map(([x, y], i) => (
          <G key={i}>
            <Ellipse cx={x} cy={y} rx={170} ry={60} />
            <Circle cx={x - 60} cy={y - 30} r={60} />
            <Circle cx={x + 40} cy={y - 50} r={80} />
          </G>
        ))}
      </G>
    );
  }
  return null;
}

// Where the pieces go: a half-drop grid (Classic, Big, Mini, Night) or scattered (Scatter).
function spots(variant: GirlyVariant, seed: string) {
  const rand = seededRandom(seed);
  if (variant === "s4") {
    return Array.from({ length: 34 }, () => ({ x: rand() * W, y: rand() * H, size: 70 + rand() * 120, rot: (rand() - 0.5) * 70 }));
  }
  const cell = variant === "s2" ? 300 : variant === "s3" ? 140 : 190;
  const out: { x: number; y: number; size: number; rot: number }[] = [];
  for (let row = 0; row * cell < H + cell; row++) {
    for (let col = 0; col * cell < W + cell; col++) {
      out.push({ x: col * cell + (row % 2 ? cell / 2 : 0), y: row * cell + cell / 2, size: cell * 0.5, rot: (rand() - 0.5) * 36 });
    }
  }
  return out;
}

export function GirlyChatArt({ themeId, variant }: { themeId: string; variant: GirlyVariant }) {
  const theme = GIRLY_THEMES.find((t) => t.id === themeId) ?? GIRLY_THEMES[0];
  const night = variant === "s5";
  const paper = night ? theme.night : theme.paper;
  const gid = `girly-${theme.id}-${variant}`; // one id per look, so thumbnails don't borrow each other's colours
  return (
    <Svg style={StyleSheet.absoluteFill} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" pointerEvents="none">
      <Defs>
        <LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={paper[0]} />
          <Stop offset="1" stopColor={paper[1]} />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={W} height={H} fill={`url(#${gid})`} />
      <Extra theme={theme} night={night} />
      <G opacity={night ? 0.75 : 0.6}>
        {spots(variant, `${theme.id}:${variant}`).map((s, i) => (
          <G key={i} transform={`translate(${s.x} ${s.y}) rotate(${s.rot}) scale(${s.size / 100}) translate(-50 -50)`}>
            {M[theme.motifs[i % theme.motifs.length]](theme.palette)}
          </G>
        ))}
      </G>
    </Svg>
  );
}
