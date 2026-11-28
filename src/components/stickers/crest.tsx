import { ClipPath, Defs, G, Path, Polygon, Rect } from "react-native-svg";

import { ShadowText } from "@/components/stickers/shadow-text";
import { seededRandom } from "@/lib/sticker-art";

export type CrestData = {
  seed: string; // the entry's id: same entry, same crest; every entry is different
  color: string; // the tournament type's colour
  initials: string; // "NO" for Night Owls
  stars: number; // 1 practice, 2 friendly, 3 serious
  ribbon: string; // text on the ribbon, e.g. "NIGHT OWLS"
};

type Props = CrestData & {
  cx: number; // centre of the crest
  top: number; // top of the shield
  size: number; // shield width in pixels (height is 1.2 x)
};

// Second colours the seed can pick (all readable next to the type colours).
const SECONDS = ["#0B0B0B", "#1E3A8A", "#7C4DFF", "#FF8A3D", "#00A88F", "#E11D48", "#3B2A1A"];

// Shapes and patterns are drawn in a 400 x 480 box, then scaled into place.
// 9 shapes x 10 patterns x 7 second colours (+ 2-4 bands for stripes/hoops).
const SHAPES = [
  "M0 0 H400 V250 C400 380 260 450 200 480 C140 450 0 380 0 250 Z", // classic shield
  "M0 240 A200 200 0 1 0 400 240 A200 200 0 1 0 0 240 Z", // round badge
  "M40 0 H360 L400 60 V260 C400 380 280 450 200 480 C120 450 0 380 0 260 V60 Z", // cut-corner shield
  "M200 0 L400 120 L400 360 L200 480 L0 360 L0 120 Z", // hexagon
  "M120 0 H280 L400 120 V360 L280 480 H120 L0 360 V120 Z", // octagon
  "M200 0 L400 240 L200 480 L0 240 Z", // diamond
  "M0 0 H400 V370 L200 480 L0 370 Z", // pennant
  "M60 0 H340 A60 60 0 0 1 400 60 V420 A60 60 0 0 1 340 480 H60 A60 60 0 0 1 0 420 V60 A60 60 0 0 1 60 0 Z", // rounded square
  "M0 70 C130 0 270 0 400 70 V260 C400 380 260 450 200 480 C140 450 0 380 0 260 Z", // arched shield
];
const PATTERNS = [
  "stripes",
  "hoops",
  "chevron",
  "quarters",
  "sash",
  "cross",
  "halves",
  "checkers",
  "saltire",
  "diamond",
] as const;

// A team crest generated for one tournament entry, like a club badge.
export function Crest({ seed, color, initials, stars, ribbon, cx, top, size }: Props) {
  const rand = seededRandom(`crest:${seed}`);
  const shape = SHAPES[Math.floor(rand() * SHAPES.length)];
  const pattern = PATTERNS[Math.floor(rand() * PATTERNS.length)];
  const second = SECONDS[Math.floor(rand() * SECONDS.length)];
  const bands = 2 + Math.floor(rand() * 3); // stripes / hoops: 2, 3 or 4 bands
  const clipId = `crest-${seed.replace(/[^a-zA-Z0-9]/g, "").slice(0, 12)}`;

  const s = size / 400; // unit -> pixels
  const x0 = cx - size / 2;
  const shapePath = transformPath(shape, x0, top, s); // the shape in real pixels

  // Polygon points from unit coordinates.
  const pts = (list: [number, number][]) => list.map(([u, v]) => `${x0 + u * s},${top + v * s}`).join(" ");

  return (
    <G>
      <Defs>
        <ClipPath id={clipId}>
          <Path d={shapePath} />
        </ClipPath>
      </Defs>

      {/* Stars for how serious it is. */}
      {Array.from({ length: stars }, (_, i) => {
        const starCx = cx + (i - (stars - 1) / 2) * 70 * s;
        return <Polygon key={i} points={starPoints(starCx, top - 55 * s, 26 * s)} fill={color} stroke="#0B0B0B" strokeWidth={3 * s} />;
      })}

      {/* The field (type colour) with the pattern (second colour), clipped to the shape. */}
      <G clipPath={`url(#${clipId})`}>
        <Rect x={x0} y={top} width={size} height={480 * s} fill={color} />
        <Pattern pattern={pattern} bands={bands} second={second} x0={x0} top={top} s={s} pts={pts} />
      </G>

      {/* Outline: thick white, thin dark inside. */}
      <Path d={shapePath} fill="none" stroke="#FFFFFF" strokeWidth={16 * s} />
      <Path d={shapePath} fill="none" stroke="#0B0B0B" strokeWidth={4 * s} />

      <ShadowText x={cx} y={top + 300 * s} size={170 * s} weight="900" fill="#FFFFFF" anchor="middle">
        {initials}
      </ShadowText>

      {/* Ribbon under the crest. */}
      <Polygon
        points={pts([[-40, 430], [440, 430], [410, 470], [440, 510], [-40, 510], [-10, 470]])}
        fill="#0B0B0B"
        stroke={color}
        strokeWidth={5 * s}
      />
      <ShadowText x={cx} y={top + 486 * s} size={Math.min(60, 670 / Math.max(6, ribbon.length)) * s} weight="900" fill="#FFFFFF" anchor="middle" spacing={3 * s}>
        {ribbon}
      </ShadowText>
    </G>
  );
}

type PatternProps = {
  pattern: (typeof PATTERNS)[number];
  bands: number;
  second: string;
  x0: number;
  top: number;
  s: number;
  pts: (list: [number, number][]) => string;
};

// The design inside the crest, in the second colour (drawn in the 400 x 480 box).
function Pattern({ pattern, bands, second, x0, top, s, pts }: PatternProps) {
  const rect = (key: string, u: number, v: number, w: number, h: number) => (
    <Rect key={key} x={x0 + u * s} y={top + v * s} width={w * s} height={h * s} fill={second} />
  );
  switch (pattern) {
    case "stripes": // vertical bands
      return <>{bandStarts(bands, 400).map((u) => rect(`s${u}`, u, 0, 400 / (bands * 2 + 1), 480))}</>;
    case "hoops": // horizontal bands
      return <>{bandStarts(bands, 480).map((v) => rect(`h${v}`, 0, v, 400, 480 / (bands * 2 + 1)))}</>;
    case "chevron": // a V across the middle
      return <Polygon points={pts([[0, 150], [200, 310], [400, 150], [400, 240], [200, 400], [0, 240]])} fill={second} />;
    case "quarters": // two opposite corners
      return (
        <>
          {rect("q1", 0, 0, 200, 240)}
          {rect("q2", 200, 240, 200, 240)}
        </>
      );
    case "sash": // one diagonal band
      return <Polygon points={pts([[0, 0], [100, 0], [400, 380], [400, 480], [300, 480], [0, 100]])} fill={second} />;
    case "cross": // a plus through the centre
      return (
        <>
          {rect("c1", 160, 0, 80, 480)}
          {rect("c2", 0, 200, 400, 80)}
        </>
      );
    case "halves": // left half
      return rect("half", 0, 0, 200, 480);
    case "checkers": // a 4 x 5 board
      return (
        <>
          {Array.from({ length: 20 }, (_, i) => {
            const col = i % 4;
            const row = Math.floor(i / 4);
            return (col + row) % 2 === 0 ? rect(`k${i}`, col * 100, row * 96, 100, 96) : null;
          })}
        </>
      );
    case "saltire": // an X
      return (
        <>
          <Polygon points={pts([[0, 0], [70, 0], [400, 410], [400, 480], [330, 480], [0, 70]])} fill={second} />
          <Polygon points={pts([[400, 0], [400, 70], [70, 480], [0, 480], [0, 410], [330, 0]])} fill={second} />
        </>
      );
    case "diamond": // a diamond in the middle
      return <Polygon points={pts([[200, 40], [370, 240], [200, 440], [30, 240]])} fill={second} />;
  }
}

// Moves and scales a path written in the 400 x 480 box. Our shapes only use
// M/L/H/V/C/A/Z, so each command's numbers are handled by type.
function transformPath(d: string, x0: number, y0: number, s: number): string {
  const tokens = d.match(/[A-Za-z]|-?\d+(?:\.\d+)?/g) ?? [];
  const out: string[] = [];
  let cmd = "";
  let index = 0; // position of a number within the current command's group
  for (const tok of tokens) {
    if (/[A-Za-z]/.test(tok)) {
      cmd = tok;
      index = 0;
      out.push(tok);
      continue;
    }
    const n = Number(tok);
    let value = n;
    if (cmd === "H") value = x0 + n * s;
    else if (cmd === "V") value = y0 + n * s;
    else if (cmd === "A") {
      // rx ry rotation large-arc sweep x y
      const k = index % 7;
      value = k === 0 || k === 1 ? n * s : k === 5 ? x0 + n * s : k === 6 ? y0 + n * s : n;
    } else {
      value = index % 2 === 0 ? x0 + n * s : y0 + n * s; // M, L, C: x, y pairs
    }
    out.push(String(Math.round(value * 10) / 10));
    index += 1;
  }
  return out.join(" ");
}

// Where n bands start when a length is split into 2n + 1 equal parts and
// every second part is coloured (so the edges stay the main colour).
function bandStarts(n: number, length: number): number[] {
  const part = length / (n * 2 + 1);
  return Array.from({ length: n }, (_, i) => part * (i * 2 + 1));
}

// A 5-pointed star around (cx, cy).
function starPoints(cx: number, cy: number, r: number): string {
  return Array.from({ length: 10 }, (_, i) => {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 === 0 ? r : r * 0.45;
    return `${cx + Math.cos(angle) * radius},${cy + Math.sin(angle) * radius}`;
  }).join(" ");
}
