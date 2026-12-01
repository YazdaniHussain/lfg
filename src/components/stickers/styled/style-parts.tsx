// The pieces each Gen Z sticker style is made of (see lib/sticker-styles.ts):
//   StyleDefs  - gradients the styles share (put once inside <Svg>)
//   Backdrop   - the full-story background (1080 x 1920)
//   Decor      - light decorations for the see-through overlay
//   Panel      - the frame the real-data art sits in (always dark inside, so
//                the kit / bracket / trail stay readable in every style)
//   Title, Pill, Label - text in the style
// Only plain shapes and gradients are used (no SVG filters), so phones and
// browsers draw them the same and screenshots (view-shot) capture them.

import type { ReactNode } from "react";
import { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, RadialGradient, Rect, Stop, Text as SvgText } from "react-native-svg";

import { STICKER_FONT } from "@/components/stickers/sticker-font";
import { seededRandom } from "@/lib/sticker-art";
import { BLUSH, CHERRY, CYAN, LIME, PINK, PIXEL_FONT, SERIF_FONT, styleById, type StickerStyleId } from "@/lib/sticker-styles";

export type Box = { x: number; y: number; width: number; height: number };
type Anchor = "start" | "middle" | "end";

const fontFor = (style: StickerStyleId) => (style === "love" ? SERIF_FONT : styleById(style).mono ? PIXEL_FONT : STICKER_FONT);
// Rough text width (no measuring in SVG): heavy sans / monospace ≈ 0.6 em per letter.
const textWidth = (text: string, size: number) => text.length * size * 0.6;
const leftOf = (x: number, w: number, anchor: Anchor) => (anchor === "middle" ? x - w / 2 : anchor === "end" ? x - w : x);

// A 4-point sparkle star.
export const sparkle = (cx: number, cy: number, r: number) =>
  `M ${cx} ${cy - r} Q ${cx + r * 0.18} ${cy - r * 0.18} ${cx + r} ${cy} Q ${cx + r * 0.18} ${cy + r * 0.18} ${cx} ${cy + r} Q ${cx - r * 0.18} ${cy + r * 0.18} ${cx - r} ${cy} Q ${cx - r * 0.18} ${cy - r * 0.18} ${cx} ${cy - r} Z`;

// A starburst sticker shape.
export function burst(cx: number, cy: number, r: number, points = 12) {
  const pts: string[] = [];
  for (let i = 0; i < points * 2; i++) {
    const a = (Math.PI * i) / points - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.62;
    pts.push(`${cx + Math.cos(a) * rr},${cy + Math.sin(a) * rr}`);
  }
  return `M ${pts.join(" L ")} Z`;
}

// A heart (point at the bottom), centred on cx, cy.
export const heartPath = (cx: number, cy: number, r: number) =>
  `M ${cx} ${cy + r * 0.9} C ${cx - r * 1.4} ${cy}, ${cx - r * 0.9} ${cy - r * 1.1}, ${cx} ${cy - r * 0.35} C ${cx + r * 0.9} ${cy - r * 1.1}, ${cx + r * 1.4} ${cy}, ${cx} ${cy + r * 0.9} Z`;

// A satin ribbon bow (Love), about 110 x 100 at s = 1, centred on its knot.
export function Bow({ cx, cy, s, color = CHERRY }: { cx: number; cy: number; s: number; color?: string }) {
  const shine = { stroke: "#FFFFFF", strokeOpacity: 0.45, strokeWidth: 3, fill: "none", strokeLinecap: "round" } as const;
  return (
    <G transform={`translate(${cx} ${cy}) scale(${s})`}>
      <Path d="M -4 4 C -12 24 -22 44 -30 62 L -18 58 L -12 70 C -6 50 0 26 2 6 Z" fill={color} />
      <Path d="M 4 4 C 12 24 22 44 30 62 L 18 58 L 12 70 C 6 50 0 26 -2 6 Z" fill={color} />
      <Path d="M -4 -2 C -22 -34 -58 -30 -54 -6 C -52 12 -24 10 -4 2 Z" fill={color} />
      <Path d="M 4 -2 C 22 -34 58 -30 54 -6 C 52 12 24 10 4 2 Z" fill={color} />
      <Path d="M -12 -8 C -24 -22 -42 -20 -44 -10" {...shine} />
      <Path d="M 12 -8 C 24 -22 42 -20 44 -10" {...shine} />
      <Rect x={-8} y={-9} width={16} height={18} rx={6} fill={color} stroke="#000000" strokeOpacity={0.15} strokeWidth={2} />
    </G>
  );
}

export function StyleDefs() {
  return (
    <Defs>
      {/* Liquid chrome: bright, dark band in the middle, bright again. */}
      <LinearGradient id="st-chrome" x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor="#FFFFFF" />
        <Stop offset="0.3" stopColor="#A9B1BB" />
        <Stop offset="0.47" stopColor="#F7F8FA" />
        <Stop offset="0.55" stopColor="#30353D" />
        <Stop offset="0.75" stopColor="#C8CED6" />
        <Stop offset="1" stopColor="#FFFFFF" />
      </LinearGradient>
      <RadialGradient id="st-ball" cx="35%" cy="30%" r="75%">
        <Stop offset="0" stopColor="#FFFFFF" />
        <Stop offset="0.45" stopColor="#B9C0C9" />
        <Stop offset="0.72" stopColor="#3A3F47" />
        <Stop offset="1" stopColor="#DFE3E8" />
      </RadialGradient>
      {/* Soft orbs: a colour fading to nothing (aura + glows). */}
      {[
        ["lime", LIME],
        ["lilac", "#B79CFF"],
        ["peach", "#FFB38A"],
        ["blue", "#7CC4FF"],
        ["pink", PINK],
        ["rose", "#FF9EB5"],
      ].map(([name, color]) => (
        <RadialGradient key={name} id={`st-orb-${name}`} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={color} stopOpacity="0.85" />
          <Stop offset="0.55" stopColor={color} stopOpacity="0.35" />
          <Stop offset="1" stopColor={color} stopOpacity="0" />
        </RadialGradient>
      ))}
      {/* Love: blush paper, lighter at the top */}
      <LinearGradient id="st-blush" x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor="#FCF0F2" />
        <Stop offset="1" stopColor="#F2CBD3" />
      </LinearGradient>
    </Defs>
  );
}

// ---------------- backgrounds (full story) ----------------

// bare: only the style's surface (colours, grid, glow, streaks), without the
// small objects (stars, chrome balls, wire ball, bursts, pixel stars). Chat
// backgrounds use it: there the objects sit on the message bubbles instead.
export function Backdrop(props: { style: StickerStyleId; seed: string; width: number; height: number; bare?: boolean }) {
  const { style, seed, width, height, bare } = props;
  const rand = seededRandom(`${style}:${seed}`);
  const W = width;
  const H = height;

  if (style === "chrome") {
    return (
      <G>
        <Rect x={0} y={0} width={W} height={H} fill="#06070A" />
        <Ellipse cx={W / 2} cy={H * 0.36} rx={W * 0.62} ry={H * 0.26} fill="url(#st-orb-lime)" opacity={0.32} />
        {bare ? null : <Circle cx={W * 0.86} cy={H * 0.09} r={78} fill="url(#st-ball)" />}
        {bare ? null : <Circle cx={W * 0.1} cy={H * 0.58} r={44} fill="url(#st-ball)" />}
        {bare ? null : <Circle cx={W * 0.93} cy={H * 0.62} r={26} fill="url(#st-ball)" />}
        {Array.from({ length: bare ? 0 : 14 }, (_, i) => {
          // Top part anywhere; lower part only on the right edge, away from the text.
          const low = rand() < 0.4;
          const x = low ? W * (0.86 + rand() * 0.12) : rand() * W;
          const y = low ? H * (0.58 + rand() * 0.38) : rand() * H * 0.17;
          return <Path key={i} d={sparkle(x, y, 14 + rand() * 34)} fill={i % 3 === 0 ? LIME : "#FFFFFF"} opacity={0.5 + rand() * 0.5} />;
        })}
      </G>
    );
  }

  if (style === "acid") {
    const horizon = H * 0.62;
    const floor = [];
    for (let i = 0; i <= 16; i++) {
      const y = horizon + Math.pow(i / 16, 1.8) * (H - horizon);
      floor.push(<Line key={`h${i}`} x1={0} y1={y} x2={W} y2={y} stroke={LIME} strokeWidth={2} opacity={0.5} />);
    }
    for (let i = -12; i <= 12; i++) {
      floor.push(<Line key={`v${i}`} x1={W / 2} y1={horizon} x2={W / 2 + i * 150} y2={H} stroke={LIME} strokeWidth={2} opacity={0.5} />);
    }
    return (
      <G>
        <Rect x={0} y={0} width={W} height={H} fill="#000000" />
        {floor}
        <Rect x={0} y={horizon - 4} width={W} height={8} fill={LIME} opacity={0.8} />
        {bare ? null : <WireBall cx={W * 0.83} cy={H * 0.1} r={120} />}
        {Array.from({ length: bare ? 0 : 18 }, (_, i) => {
          const x = rand() * W;
          const y = rand() * horizon;
          return (
            <Path key={i} d={`M ${x - 10} ${y} H ${x + 10} M ${x} ${y - 10} V ${y + 10}`} stroke={LIME} strokeWidth={3} opacity={0.6} />
          );
        })}
      </G>
    );
  }

  if (style === "brutal") {
    const dots = [];
    for (let row = 0; row < 16; row++) {
      for (let col = 0; col < 16; col++) {
        const r = Math.max(0, 9 - (row + col) * 0.32);
        if (r > 0.6) dots.push(<Circle key={`${row}-${col}`} cx={W - 30 - col * 30} cy={30 + row * 30} r={r} fill="#000000" />);
      }
    }
    return (
      <G>
        <Rect x={0} y={0} width={W} height={H} fill={LIME} />
        {dots}
        <Circle cx={W * 0.12} cy={H * 0.62} r={210} fill={PINK} stroke="#000" strokeWidth={8} />
        <Path
          d={`M 0 ${H * 0.99} L ${W * 0.2} ${H * 0.965} L ${W * 0.4} ${H * 0.99} L ${W * 0.6} ${H * 0.965} L ${W * 0.8} ${H * 0.99} L ${W} ${H * 0.965}`}
          stroke="#000"
          strokeWidth={10}
          fill="none"
        />
        <G opacity={bare ? 0 : 1}>
          <Path d={burst(W * 0.84 + 10, 150 + 10, 92)} fill="#000" />
          <Path d={burst(W * 0.84, 150, 92)} fill="#FFFFFF" stroke="#000" strokeWidth={7} />
          <SvgText fontFamily={STICKER_FONT} x={W * 0.84} y={164} fontSize={40} fontWeight="900" textAnchor="middle" fill="#000">
            LFG!
          </SvgText>
        </G>
      </G>
    );
  }

  if (style === "aura") {
    return (
      <G>
        <Rect x={0} y={0} width={W} height={H} fill="#0D0B12" />
        <Circle cx={W * 0.18} cy={H * 0.2} r={560} fill="url(#st-orb-lime)" opacity={0.75} />
        <Circle cx={W * 0.88} cy={H * 0.38} r={600} fill="url(#st-orb-lilac)" opacity={0.85} />
        <Circle cx={W * 0.3} cy={H * 0.78} r={640} fill="url(#st-orb-peach)" opacity={0.7} />
        <Circle cx={W * 0.95} cy={H * 0.95} r={460} fill="url(#st-orb-blue)" opacity={0.6} />
        {/* film grain: tiny seeded dots */}
        {Array.from({ length: 420 }, (_, i) => (
          <Rect key={i} x={rand() * W} y={rand() * H} width={2.5} height={2.5} fill="#FFFFFF" opacity={0.05 + rand() * 0.1} />
        ))}
        {bare ? null : <Path d={sparkle(W * 0.86, H * 0.08, 30)} fill="#FFFFFF" />}
      </G>
    );
  }

  if (style === "swiss") {
    return (
      <G>
        <Rect x={0} y={0} width={W} height={H} fill="#F2F1EC" />
        {Array.from({ length: 11 }, (_, i) => (
          <Line key={`c${i}`} x1={90 * (i + 1)} y1={0} x2={90 * (i + 1)} y2={H} stroke="#000" strokeWidth={1.2} opacity={0.1} />
        ))}
        {Array.from({ length: 11 }, (_, i) => (
          <Line key={`r${i}`} x1={0} y1={160 * (i + 1)} x2={W} y2={160 * (i + 1)} stroke="#000" strokeWidth={1.2} opacity={0.1} />
        ))}
        <Circle cx={W * 0.82} cy={H * 0.6} r={250} fill={LIME} />
        <Rect x={90} y={H - 150} width={360} height={10} fill="#000" />
        {bare ? null : (
          <SvgText fontFamily={STICKER_FONT} x={W - 90} y={150} fontSize={34} fontWeight="700" textAnchor="end" fill="#000">
            {String(1 + Math.floor(rand() * 9)).padStart(2, "0")}
          </SvgText>
        )}
      </G>
    );
  }

  if (style === "sort") {
    const pal = [LIME, "#E9FF8C", "#FFFFFF", PINK, "#7A5CFF", CYAN];
    const streaks = [];
    for (let i = 0; i < 70; i++) {
      // Most streaks bunch into two "glitch bands".
      const y = i % 2 === 0 ? H * 0.12 + (rand() - 0.5) * 260 : H * 0.54 + (rand() - 0.5) * 160;
      streaks.push(
        <Rect
          key={i}
          x={rand() * W * 0.8}
          y={y}
          width={60 + rand() * 520}
          height={4 + rand() * 14}
          fill={pal[Math.floor(rand() * pal.length)]}
          opacity={0.25 + rand() * 0.6}
        />
      );
    }
    return (
      <G>
        <Rect x={0} y={0} width={W} height={H} fill="#050505" />
        {Array.from({ length: 48 }, (_, i) => (
          <Rect key={`s${i}`} x={0} y={i * 40} width={W} height={2} fill="#FFFFFF" opacity={0.03} />
        ))}
        {streaks}
      </G>
    );
  }

  if (style === "love") {
    return (
      <G>
        <Rect x={0} y={0} width={W} height={H} fill="url(#st-blush)" />
        <Circle cx={W * 0.88} cy={H * 0.14} r={560} fill="url(#st-orb-rose)" opacity={0.5} />
        <Circle cx={W * 0.08} cy={H * 0.74} r={620} fill="url(#st-orb-rose)" opacity={0.35} />
        {/* paper grain */}
        {Array.from({ length: 320 }, (_, i) => (
          <Rect key={`g${i}`} x={rand() * W} y={rand() * H} width={2.5} height={2.5} fill={CHERRY} opacity={0.04 + rand() * 0.06} />
        ))}
        {bare ? null : (
          <G>
            {/* thin outline hearts: across the top and down the right edge */}
            {Array.from({ length: 9 }, (_, i) => {
              const low = rand() < 0.4;
              const x = low ? W * (0.84 + rand() * 0.12) : rand() * W;
              const y = low ? H * (0.5 + rand() * 0.45) : H * (0.03 + rand() * 0.15);
              const r = 18 + rand() * 34;
              return (
                <Path
                  key={`h${i}`}
                  d={heartPath(x, y, r)}
                  fill={i % 4 === 0 ? CHERRY : "none"}
                  stroke={CHERRY}
                  strokeWidth={4}
                  transform={`rotate(${(rand() - 0.5) * 40} ${x} ${y})`}
                />
              );
            })}
            <Bow cx={W * 0.8} cy={H * 0.075} s={2} />
            {Array.from({ length: 5 }, (_, i) => (
              <Path key={`s${i}`} d={sparkle(rand() * W, H * (0.04 + rand() * 0.2), 12 + rand() * 16)} fill="#FFFFFF" />
            ))}
          </G>
        )}
      </G>
    );
  }

  // pixel: a dithered arcade sunset, pixel stars and a pixel grid floor.
  const P = 24;
  const bands = ["#120A24", "#1C0F3A", "#2A1352", "#3D1A66", "#6A1F7A", "#B0287F"];
  const bandH = (H * 0.62) / bands.length;
  const out = [];
  bands.forEach((c, i) => out.push(<Rect key={`b${i}`} x={0} y={i * bandH} width={W} height={bandH + 1} fill={c} />));
  bands.slice(1).forEach((c, i) => {
    const y = (i + 1) * bandH - P;
    for (let col = 0; col < W / P; col++)
      if (col % 2 === 0) out.push(<Rect key={`d${i}-${col}`} x={col * P} y={y} width={P} height={P} fill={c} />);
  });
  // pixel sun
  const sunCx = W / 2;
  const sunCy = H * 0.62;
  for (let r = 0; r < 9; r++) {
    const half = Math.round(Math.sqrt(81 - (r - 0) ** 2)) * P;
    out.push(
      <Rect
        key={`sun${r}`}
        x={sunCx - half}
        y={sunCy - (r + 1) * P}
        width={half * 2}
        height={P}
        fill={r % 3 === 2 ? "#B0287F" : "#FFB347"}
      />
    );
  }
  out.push(<Rect key="floor" x={0} y={H * 0.62} width={W} height={H * 0.38} fill="#120A24" />);
  for (let i = 0; i <= 12; i++) {
    const y = H * 0.62 + Math.pow(i / 12, 1.7) * H * 0.38;
    out.push(<Rect key={`gh${i}`} x={0} y={y} width={W} height={4} fill={PINK} opacity={0.7} />);
  }
  for (let i = -10; i <= 10; i++) {
    out.push(<Line key={`gv${i}`} x1={W / 2} y1={H * 0.62} x2={W / 2 + i * 140} y2={H} stroke={PINK} strokeWidth={4} opacity={0.7} />);
  }
  for (let i = 0; i < (bare ? 0 : 26); i++) {
    const s = rand() < 0.3 ? P : P / 2;
    out.push(
      <Rect
        key={`st${i}`}
        x={Math.floor((rand() * W) / 12) * 12}
        y={Math.floor((rand() * H * 0.5) / 12) * 12}
        width={s}
        height={s}
        fill={i % 4 === 0 ? LIME : "#FFFFFF"}
      />
    );
  }
  return <G>{out}</G>;
}

// A wireframe ball (meridians + latitudes), tilted.
export function WireBall({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  return (
    <G transform={`translate(${cx} ${cy}) rotate(-22)`}>
      {[1, 0.72, 0.4, 0.1].map((k) => (
        <Ellipse key={`m${k}`} rx={r * k} ry={r} fill="none" stroke={LIME} strokeWidth={3} />
      ))}
      {[-0.7, -0.35, 0, 0.35, 0.7].map((k) => {
        const w = Math.sqrt(1 - k * k) * r;
        return <Ellipse key={`l${k}`} cy={k * r} rx={w} ry={w * 0.18} fill="none" stroke={LIME} strokeWidth={3} />;
      })}
    </G>
  );
}

// ---------------- overlay decorations (see-through) ----------------

export function Decor({ style, seed, around }: { style: StickerStyleId; seed: string; around: Box }) {
  const rand = seededRandom(`decor:${style}:${seed}`);
  const { x, y, width: w, height: h } = around;
  if (style === "chrome") {
    return (
      <G>
        <Circle cx={x + w - 10} cy={y + 10} r={46} fill="url(#st-ball)" />
        {[0, 1, 2, 3, 4].map((i) => (
          <Path
            key={i}
            d={sparkle(x + rand() * w, y + (i % 2 ? h + 40 : -30) + rand() * 30, 16 + rand() * 22)}
            fill={i % 2 ? LIME : "#FFFFFF"}
          />
        ))}
      </G>
    );
  }
  if (style === "acid") {
    return (
      <G>
        {Array.from({ length: 6 }, (_, i) => (
          <Line
            key={i}
            x1={x - 30}
            y1={y + h + 20 + i * i * 5}
            x2={x + w + 30}
            y2={y + h + 20 + i * i * 5}
            stroke={LIME}
            strokeWidth={2}
            opacity={0.6}
          />
        ))}
        <WireBall cx={x + w - 20} cy={y + 20} r={60} />
      </G>
    );
  }
  if (style === "brutal") {
    return (
      <G>
        <Path d={burst(x + w - 30 + 8, y + 20 + 8, 70)} fill="#000" />
        <Path d={burst(x + w - 30, y + 20, 70)} fill={PINK} stroke="#000" strokeWidth={6} />
        <SvgText fontFamily={STICKER_FONT} x={x + w - 30} y={y + 32} fontSize={30} fontWeight="900" textAnchor="middle" fill="#000">
          GO!
        </SvgText>
        <Rect x={x + 30} y={y - 22} width={150} height={44} fill="#FFFFFF" opacity={0.85} transform={`rotate(-6 ${x + 105} ${y})`} />
      </G>
    );
  }
  if (style === "aura") {
    return (
      <G>
        <Circle cx={x + w * 0.15} cy={y + h * 0.2} r={w * 0.45} fill="url(#st-orb-lime)" opacity={0.45} />
        <Circle cx={x + w * 0.9} cy={y + h * 0.8} r={w * 0.45} fill="url(#st-orb-lilac)" opacity={0.5} />
      </G>
    );
  }
  if (style === "sort") {
    const pal = [LIME, PINK, "#FFFFFF", CYAN];
    return (
      <G>
        {Array.from({ length: 22 }, (_, i) => (
          <Rect
            key={i}
            x={x + w - 80 + rand() * 60}
            y={y + rand() * h}
            width={60 + rand() * 180}
            height={4 + rand() * 10}
            fill={pal[i % pal.length]}
            opacity={0.5 + rand() * 0.5}
          />
        ))}
      </G>
    );
  }
  if (style === "pixel") {
    return (
      <G>
        {Array.from({ length: 10 }, (_, i) => {
          const s = i % 3 === 0 ? 24 : 12;
          const px = x + Math.floor((rand() * w) / 12) * 12;
          const py = i % 2 ? y - 40 - Math.floor(rand() * 4) * 12 : y + h + 24 + Math.floor(rand() * 4) * 12;
          return <Rect key={i} x={px} y={py} width={s} height={s} fill={i % 4 === 0 ? PINK : LIME} />;
        })}
      </G>
    );
  }
  if (style === "love") {
    return (
      <G>
        <Bow cx={x + 40} cy={y - 6} s={1.3} />
        {Array.from({ length: 5 }, (_, i) => {
          const hx = x + w * (0.55 + rand() * 0.5);
          const hy = i % 2 ? y - 40 - rand() * 50 : y + h + 30 + rand() * 50;
          return <Path key={i} d={heartPath(hx, hy, 14 + rand() * 18)} fill={i === 0 ? CHERRY : "none"} stroke={CHERRY} strokeWidth={4} />;
        })}
        <Path d={sparkle(x + w + 10, y + h * 0.3, 22)} fill="#FFFFFF" />
      </G>
    );
  }
  return null; // swiss: the grid panel says it all
}

// ---------------- the frame around the real-data art ----------------

export function Panel({ style, box, caption, children }: { style: StickerStyleId; box: Box; caption?: string; children: ReactNode }) {
  const { x, y, width: w, height: h } = box;
  let frame: ReactNode;
  if (style === "chrome") {
    frame = (
      <>
        <Rect x={x} y={y} width={w} height={h} rx={44} fill="#0B0D11" opacity={0.94} />
        <Rect x={x} y={y} width={w} height={h} rx={44} fill="none" stroke="url(#st-chrome)" strokeWidth={8} />
        <Rect x={x + 14} y={y + 14} width={w - 28} height={h - 28} rx={32} fill="none" stroke={LIME} strokeWidth={2} opacity={0.6} />
      </>
    );
  } else if (style === "acid") {
    const c = 46;
    frame = (
      <>
        <Rect x={x} y={y} width={w} height={h} fill="#000000" stroke={LIME} strokeWidth={4} />
        {[
          [x - 14, y - 14, 1, 1],
          [x + w + 14, y - 14, -1, 1],
          [x - 14, y + h + 14, 1, -1],
          [x + w + 14, y + h + 14, -1, -1],
        ].map(([cx, cy, dx, dy], i) => (
          <Path key={i} d={`M ${cx} ${cy + dy * c} V ${cy} H ${cx + dx * c}`} stroke={LIME} strokeWidth={8} fill="none" />
        ))}
      </>
    );
  } else if (style === "brutal") {
    frame = (
      <>
        <Rect x={x + 22} y={y + 22} width={w} height={h} rx={26} fill="#000000" />
        <Rect x={x} y={y} width={w} height={h} rx={26} fill="#121212" stroke="#000000" strokeWidth={10} />
      </>
    );
  } else if (style === "aura") {
    frame = (
      <>
        <Rect x={x} y={y} width={w} height={h} rx={64} fill="#0D0B12" opacity={0.55} />
        <Rect
          x={x}
          y={y}
          width={w}
          height={h}
          rx={64}
          fill="#FFFFFF"
          opacity={0.06}
          stroke="#FFFFFF"
          strokeOpacity={0.35}
          strokeWidth={3}
        />
      </>
    );
  } else if (style === "swiss") {
    frame = <Rect x={x} y={y} width={w} height={h} fill="#0B0B0B" />;
  } else if (style === "sort") {
    frame = (
      <>
        <Rect x={x} y={y} width={w} height={h} fill="#000000" stroke={LIME} strokeWidth={3} />
        <Rect x={x - 10} y={y + h * 0.3} width={w * 0.4} height={6} fill={PINK} opacity={0.8} />
        <Rect x={x + w * 0.5} y={y + h * 0.72} width={w * 0.6} height={5} fill={CYAN} opacity={0.8} />
      </>
    );
  } else if (style === "love") {
    // a deep wine card with a blush outline and a bow on top
    frame = (
      <>
        <Rect x={x - 14} y={y - 14} width={w + 28} height={h + 28} rx={54} fill="none" stroke={BLUSH} strokeWidth={3} />
        <Rect x={x} y={y} width={w} height={h} rx={40} fill="#2A0A12" stroke={CHERRY} strokeWidth={6} />
        <Bow cx={x + w / 2} cy={y - 8} s={1.1} />
      </>
    );
  } else {
    // pixel: square, double border (lime outside, pink inside), like an arcade screen.
    frame = (
      <>
        <Rect x={x} y={y} width={w} height={h} fill="#120A24" />
        <Rect x={x + 6} y={y + 6} width={w - 12} height={h - 12} fill="none" stroke={LIME} strokeWidth={12} />
        <Rect x={x + 24} y={y + 24} width={w - 48} height={h - 48} fill="none" stroke={PINK} strokeWidth={6} />
      </>
    );
  }
  return (
    <G>
      {frame}
      {caption ? (
        <SvgText
          fontFamily={fontFor(style)}
          x={x}
          y={y - 18}
          fontSize={26}
          fontWeight="800"
          letterSpacing={4}
          fill={style === "swiss" || style === "brutal" ? "#000000" : style === "love" ? CHERRY : style === "aura" ? "#FFFFFF" : LIME}
          fillOpacity={style === "aura" ? 0.8 : 1}
        >
          {caption}
        </SvgText>
      ) : null}
      {children}
    </G>
  );
}

// ---------------- text ----------------

type TextProps = {
  style: StickerStyleId;
  x: number;
  y: number; // baseline
  size: number;
  text: string;
  anchor?: Anchor;
  onPhoto?: boolean; // the see-through overlay: make sure it reads on any photo
};

// Big headline text, treated per style.
export function Title({ style, x, y, size, text, anchor = "start", onPhoto }: TextProps) {
  const font = fontFor(style);
  const shown = style === "aura" || style === "love" ? text.toLowerCase() : text.toUpperCase();
  const w = textWidth(shown, size);
  const left = leftOf(x, w, anchor);
  const common = { fontFamily: font, fontSize: size, textAnchor: anchor, x, y } as const;

  if (style === "chrome") {
    return (
      <G>
        <SvgText {...common} fontWeight="900" letterSpacing={-2} fill="none" stroke={LIME} strokeWidth={size * 0.1} strokeLinejoin="round">
          {shown}
        </SvgText>
        <SvgText {...common} fontWeight="900" letterSpacing={-2} fill="url(#st-chrome)" stroke="#15181D" strokeWidth={size * 0.04}>
          {shown}
        </SvgText>
      </G>
    );
  }
  if (style === "acid") {
    return (
      <G>
        <SvgText {...common} x={x + size * 0.06} y={y + size * 0.06} fontWeight="900" letterSpacing={2} fill={LIME} opacity={0.35}>
          {shown}
        </SvgText>
        <SvgText {...common} fontWeight="900" letterSpacing={2} fill="#000000" stroke={LIME} strokeWidth={size * 0.06}>
          {shown}
        </SvgText>
      </G>
    );
  }
  if (style === "brutal") {
    const pad = size * 0.24;
    const top = y - size * 0.84;
    const height = size * 1.04;
    return (
      <G>
        <Rect x={left - pad + 16} y={top + 16} width={w + pad * 2} height={height} fill="#000000" />
        <Rect x={left - pad} y={top} width={w + pad * 2} height={height} fill="#FFFFFF" stroke="#000000" strokeWidth={7} />
        <SvgText {...common} fontWeight="900" letterSpacing={0} fill="#000000">
          {shown}
        </SvgText>
      </G>
    );
  }
  if (style === "aura") {
    return (
      <G>
        <SvgText {...common} x={x + 3} y={y + 6} fontWeight="700" letterSpacing={-2} fill="#000000" opacity={onPhoto ? 0.55 : 0.25}>
          {shown}
        </SvgText>
        <SvgText {...common} fontWeight="700" letterSpacing={-2} fill="#FFFFFF">
          {shown}
        </SvgText>
      </G>
    );
  }
  if (style === "swiss") {
    return (
      <G>
        {onPhoto ? <Rect x={left - size * 0.25} y={y - size * 0.9} width={w + size * 0.5} height={size * 1.2} fill="#F2F1EC" /> : null}
        <SvgText {...common} fontWeight="800" letterSpacing={-size * 0.05} fill="#0B0B0B">
          {shown}
        </SvgText>
      </G>
    );
  }
  if (style === "sort") {
    const rand = seededRandom(`title:${text}`);
    return (
      <G>
        <SvgText {...common} x={x - size * 0.05} fontWeight="900" letterSpacing={-1} fill={PINK} opacity={0.85}>
          {shown}
        </SvgText>
        <SvgText {...common} x={x + size * 0.05} fontWeight="900" letterSpacing={-1} fill={CYAN} opacity={0.85}>
          {shown}
        </SvgText>
        <SvgText {...common} fontWeight="900" letterSpacing={-1} fill={LIME}>
          {shown}
        </SvgText>
        {/* pixels "sorted" sideways out of the letters */}
        {Array.from({ length: 9 }, (_, i) => (
          <Rect
            key={i}
            x={left + w * (0.45 + rand() * 0.5)}
            y={y - size * (0.15 + rand() * 0.6)}
            width={size * (0.4 + rand() * 1.6)}
            height={size * 0.06}
            fill={[LIME, "#FFFFFF", PINK][i % 3]}
            opacity={0.6 + rand() * 0.4}
          />
        ))}
      </G>
    );
  }
  if (style === "love") {
    // cherry serif italics; on a photo a soft white glow behind it
    return (
      <G>
        {onPhoto ? (
          <SvgText {...common} x={x + 3} y={y + 4} fontStyle="italic" fontWeight="700" letterSpacing={-1} fill="#FFFFFF" opacity={0.85}>
            {shown}
          </SvgText>
        ) : null}
        <SvgText {...common} fontStyle="italic" fontWeight="700" letterSpacing={-1} fill={CHERRY}>
          {shown}
        </SvgText>
      </G>
    );
  }
  // pixel
  return (
    <G>
      <SvgText {...common} x={x + size * 0.08} y={y + size * 0.08} fontWeight="900" fill={PINK}>
        {shown}
      </SvgText>
      <SvgText {...common} fontWeight="900" fill={LIME}>
        {shown}
      </SvgText>
    </G>
  );
}

// A small label in a pill / block (the kicker: "WE'RE IN", "MY LFG STATS").
export function Pill({
  style,
  x,
  y,
  text,
  anchor = "start",
}: {
  style: StickerStyleId;
  x: number;
  y: number;
  text: string;
  anchor?: Anchor;
}) {
  const size = 34;
  const w = textWidth(text, size) + 70;
  const left = leftOf(x, w, anchor);
  const h = 64;
  const top = y - h / 2;
  const t = (fill: string) => (
    <SvgText
      fontFamily={fontFor(style)}
      x={left + w / 2}
      y={y + size * 0.36}
      fontSize={size}
      fontWeight="900"
      letterSpacing={4}
      textAnchor="middle"
      fill={fill}
    >
      {text}
    </SvgText>
  );
  switch (style) {
    case "chrome":
      return (
        <G>
          <Rect x={left} y={top} width={w} height={h} rx={h / 2} fill="url(#st-chrome)" stroke={LIME} strokeWidth={3} />
          {t("#0B0B0B")}
        </G>
      );
    case "acid":
      return (
        <G>
          <Rect x={left} y={top} width={w} height={h} rx={h / 2} fill="#000000" stroke={LIME} strokeWidth={4} />
          {t(LIME)}
        </G>
      );
    case "brutal":
      return (
        <G>
          <Rect x={left + 10} y={top + 10} width={w} height={h} fill="#000000" />
          <Rect x={left} y={top} width={w} height={h} fill={PINK} stroke="#000000" strokeWidth={6} />
          {t("#000000")}
        </G>
      );
    case "aura":
      return (
        <G>
          <Rect
            x={left}
            y={top}
            width={w}
            height={h}
            rx={h / 2}
            fill="#FFFFFF"
            opacity={0.18}
            stroke="#FFFFFF"
            strokeOpacity={0.5}
            strokeWidth={2}
          />
          {t("#FFFFFF")}
        </G>
      );
    case "swiss":
      return (
        <G>
          <Rect x={left} y={top} width={w} height={h} fill="#0B0B0B" />
          {t("#F2F1EC")}
        </G>
      );
    case "sort":
      return (
        <G>
          <Rect x={left - 8} y={top + 6} width={w} height={h} fill={PINK} />
          <Rect x={left} y={top} width={w} height={h} fill={LIME} />
          {t("#000000")}
        </G>
      );
    case "love":
      return (
        <G>
          <Rect x={left} y={top} width={w} height={h} rx={h / 2} fill="#FFF6F7" stroke={CHERRY} strokeWidth={3} />
          {t(CHERRY)}
        </G>
      );
    default:
      return (
        <G>
          <Rect x={left + 8} y={top + 8} width={w} height={h} fill={PINK} />
          <Rect x={left} y={top} width={w} height={h} fill={LIME} />
          {t("#120A24")}
        </G>
      );
  }
}

// Normal text in the style's font (lines, numbers' labels, footer).
export function Label(props: {
  style: StickerStyleId;
  x: number;
  y: number;
  size: number;
  text: string;
  color: string;
  weight?: "500" | "700" | "800" | "900";
  anchor?: Anchor;
  spacing?: number;
  onPhoto?: boolean;
}) {
  const { style, x, y, size, text, color, weight = "700", anchor = "start", spacing = 0, onPhoto } = props;
  const common = { fontFamily: fontFor(style), fontSize: size, fontWeight: weight, textAnchor: anchor, letterSpacing: spacing } as const;
  return (
    <G>
      {onPhoto ? (
        <SvgText {...common} x={x + 3} y={y + 4} fill="#000000" opacity={0.6}>
          {text}
        </SvgText>
      ) : null}
      <SvgText {...common} x={x} y={y} fill={color}>
        {text}
      </SvgText>
    </G>
  );
}
