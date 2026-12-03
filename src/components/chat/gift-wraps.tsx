import { useId, type ReactNode } from "react";
import Svg, { Circle, ClipPath, Defs, G, Path, Rect } from "react-native-svg";

import { colors } from "@/constants/theme";

// Wrapping paper for gifts: a colour, a ribbon colour and maybe a pattern.
// Plain = single colours; Bold = tough / sporty; Cute = soft / girly.
export type Pattern = "dots" | "hearts" | "stars" | "stripes" | "checker" | "camo" | "carbon" | "bolts" | "clouds" | "gingham" | "rivets";
export type Wrap = { paper: string; ribbon: string; pattern?: Pattern; ink?: string; group: "plain" | "bold" | "cute"; label: string };

export const WRAPS: Record<string, Wrap> = {
  // plain (the first six, kept as they were)
  lime: { paper: colors.accent, ribbon: "#FF3B6B", group: "plain", label: "Lime" },
  pink: { paper: "#FF6FAE", ribbon: "#FFFFFF", group: "plain", label: "Pink" },
  gold: { paper: "#F5C542", ribbon: "#B3122E", group: "plain", label: "Gold" },
  blue: { paper: "#3D7BFF", ribbon: "#FFD400", group: "plain", label: "Blue" },
  red: { paper: "#E3263B", ribbon: "#FFFFFF", group: "plain", label: "Red" },
  purple: { paper: "#8E5CFF", ribbon: "#7CFFD9", group: "plain", label: "Purple" },
  // bold
  camo: { paper: "#5B6B3A", ribbon: "#1E1E1E", pattern: "camo", ink: "#36421F", group: "bold", label: "Camo" },
  carbon: { paper: "#1C1C1F", ribbon: "#C6FF00", pattern: "carbon", ink: "#34343A", group: "bold", label: "Carbon" },
  jersey: { paper: "#14284B", ribbon: "#E3263B", pattern: "stripes", ink: "#FFFFFF", group: "bold", label: "Jersey" },
  racing: { paper: "#111111", ribbon: "#E3263B", pattern: "checker", ink: "#FFFFFF", group: "bold", label: "Racing" },
  steel: { paper: "#55606B", ribbon: "#FF7A00", pattern: "rivets", ink: "#9AA4AE", group: "bold", label: "Steel" },
  thunder: { paper: "#0D1B3E", ribbon: "#FFD400", pattern: "bolts", ink: "#FFD400", group: "bold", label: "Thunder" },
  // cute
  blush: { paper: "#FFC2D6", ribbon: "#FF4D8D", pattern: "dots", ink: "#FFFFFF", group: "cute", label: "Blush" },
  lilac: { paper: "#D9C2FF", ribbon: "#9B5DE5", pattern: "hearts", ink: "#FFFFFF", group: "cute", label: "Lilac hearts" },
  strawberry: { paper: "#FF5C7A", ribbon: "#4CBF5A", pattern: "dots", ink: "#FFE14D", group: "cute", label: "Strawberry" },
  cloud: { paper: "#BDE3FF", ribbon: "#FF8FB8", pattern: "clouds", ink: "#FFFFFF", group: "cute", label: "Cloud" },
  butter: { paper: "#FFF1A8", ribbon: "#FF8FB8", pattern: "gingham", ink: "#FFC84A", group: "cute", label: "Butter" },
  peach: { paper: "#FFD1B3", ribbon: "#FF7A59", pattern: "stars", ink: "#FFFFFF", group: "cute", label: "Peach stars" },
};
export const wrapOf = (key: string | undefined) => WRAPS[key ?? "lime"] ?? WRAPS.lime;

const HEART = (x: number, y: number, s: number) =>
  `M${x} ${y + s * 0.9} C${x - s * 1.4} ${y} ${x - s * 0.7} ${y - s * 0.9} ${x} ${y - s * 0.2} C${x + s * 0.7} ${y - s * 0.9} ${x + s * 1.4} ${y} ${x} ${y + s * 0.9}Z`;
const SPARK = (x: number, y: number, s: number) =>
  `M${x} ${y - s}L${x + s * 0.3} ${y - s * 0.3}L${x + s} ${y}L${x + s * 0.3} ${y + s * 0.3}L${x} ${y + s}L${x - s * 0.3} ${y + s * 0.3}L${x - s} ${y}L${x - s * 0.3} ${y - s * 0.3}Z`;

// The pattern's shapes over a box (x, y, w, h), in the drawing's units.
function PatternShapes({ pattern, ink, x, y, w, h }: { pattern: Pattern; ink: string; x: number; y: number; w: number; h: number }) {
  const grid = (step: number, draw: (cx: number, cy: number, i: number) => ReactNode) => {
    const out: ReactNode[] = [];
    let i = 0;
    for (let cy = y + step / 2; cy < y + h + step; cy += step)
      for (let cx = x + step / 2 + ((Math.round((cy - y) / step) % 2) * step) / 2; cx < x + w + step; cx += step)
        out.push(draw(cx, cy, i++));
    return out;
  };
  switch (pattern) {
    case "dots":
      return (
        <G fill={ink}>
          {grid(11, (cx, cy, i) => (
            <Circle key={i} cx={cx} cy={cy} r={2.4} />
          ))}
        </G>
      );
    case "hearts":
      return (
        <G fill={ink}>
          {grid(16, (cx, cy, i) => (
            <Path key={i} d={HEART(cx, cy, 3.2)} />
          ))}
        </G>
      );
    case "stars":
      return (
        <G fill={ink}>
          {grid(15, (cx, cy, i) => (
            <Path key={i} d={SPARK(cx, cy, 3.6)} />
          ))}
        </G>
      );
    case "rivets":
      return (
        <G fill={ink}>
          {grid(13, (cx, cy, i) => (
            <Circle key={i} cx={cx} cy={cy} r={1.5} />
          ))}
        </G>
      );
    case "clouds":
      return (
        <G fill={ink}>
          {grid(24, (cx, cy, i) => (
            <G key={i}>
              <Circle cx={cx - 4} cy={cy} r={3.5} />
              <Circle cx={cx} cy={cy - 2.5} r={4.2} />
              <Circle cx={cx + 4.5} cy={cy} r={3.5} />
              <Rect x={cx - 4} y={cy} width={8.5} height={3.5} />
            </G>
          ))}
        </G>
      );
    case "stripes":
      return (
        <G fill={ink}>
          {Array.from({ length: Math.ceil(h / 14) + 1 }, (_, i) => (
            <Rect key={i} x={x} y={y + 5 + i * 14} width={w} height={2.6} />
          ))}
        </G>
      );
    case "gingham":
      return (
        <G fill={ink} opacity={0.55}>
          {Array.from({ length: Math.ceil(w / 12) + 1 }, (_, i) => (
            <Rect key={`v${i}`} x={x + i * 12} y={y} width={6} height={h} />
          ))}
          {Array.from({ length: Math.ceil(h / 12) + 1 }, (_, i) => (
            <Rect key={`h${i}`} x={x} y={y + i * 12} width={w} height={6} />
          ))}
        </G>
      );
    case "checker":
      return (
        <G fill={ink}>
          {Array.from({ length: Math.ceil(h / 8) + 1 }, (_, r) =>
            Array.from({ length: Math.ceil(w / 8) + 1 }, (_, c) =>
              (r + c) % 2 ? <Rect key={`${r}-${c}`} x={x + c * 8} y={y + r * 8} width={8} height={8} /> : null
            )
          )}
        </G>
      );
    case "carbon":
      return (
        <G stroke={ink} strokeWidth={2.2}>
          {Array.from({ length: Math.ceil((w + h) / 6) }, (_, i) => (
            <Path key={i} d={`M${x + i * 6} ${y} L${x + i * 6 - h} ${y + h}`} />
          ))}
        </G>
      );
    case "bolts":
      return (
        <G fill={ink}>
          {grid(22, (cx, cy, i) => (
            <Path
              key={i}
              d={`M${cx + 1} ${cy - 6} L${cx - 3} ${cy + 1} L${cx} ${cy + 1} L${cx - 1} ${cy + 6} L${cx + 3} ${cy - 1} L${cx} ${cy - 1} Z`}
            />
          ))}
        </G>
      );
    case "camo":
      return (
        <G>
          {[
            [0.15, 0.2, 9, 6, ink],
            [0.55, 0.15, 11, 7, "#8A8F5C"],
            [0.85, 0.35, 8, 9, ink],
            [0.3, 0.55, 12, 7, "#8A8F5C"],
            [0.7, 0.7, 10, 8, ink],
            [0.1, 0.85, 9, 6, "#2A2F1C"],
            [0.45, 0.9, 8, 6, ink],
            [0.9, 0.9, 7, 6, "#8A8F5C"],
          ].map(([fx, fy, rx, ry, c], i) => (
            <Path
              key={i}
              d={`M${x + (fx as number) * w - (rx as number)} ${y + (fy as number) * h} q${(rx as number) * 0.5} -${ry} ${rx} -${(ry as number) * 0.4} t${rx} ${(ry as number) * 0.6} q-${(rx as number) * 0.6} ${ry} -${(rx as number) * 2} ${(ry as number) * 0.3}Z`}
              fill={c as string}
            />
          ))}
        </G>
      );
  }
}

// Paints a pattern inside a shape (the SVG path `clip`) over its box. Plain
// wraps (no pattern) draw nothing.
export function WrapPattern({ wrap, clip, x, y, w, h }: { wrap: Wrap; clip: string; x: number; y: number; w: number; h: number }) {
  const id = `wp${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  if (!wrap.pattern) return null;
  return (
    <>
      <Defs>
        <ClipPath id={id}>
          <Path d={clip} />
        </ClipPath>
      </Defs>
      <G clipPath={`url(#${id})`}>
        <PatternShapes pattern={wrap.pattern} ink={wrap.ink ?? "#FFFFFF"} x={x} y={y} w={w} h={h} />
      </G>
    </>
  );
}

// A round swatch for the picker: the paper with its pattern.
export function WrapSwatch({ wrapKey, size = 28 }: { wrapKey: string; size?: number }) {
  const wrap = wrapOf(wrapKey);
  const circle = `M14 0 A14 14 0 1 1 13.99 0Z`;
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28">
      <Circle cx={14} cy={14} r={14} fill={wrap.paper} />
      <WrapPattern wrap={wrap} clip={circle} x={0} y={0} w={28} h={28} />
      <Rect x={12} y={0} width={4} height={28} fill={wrap.ribbon} opacity={0.9} />
    </Svg>
  );
}
