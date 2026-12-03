import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { G, Path, Polygon } from "react-native-svg";

// The drawing tools shared by chat drawing and the story editor.
//   pen         = a normal round line
//   arrow       = a line with an arrow head where you lift your finger
//   highlighter = wide, see-through, flat ends (like a marker over text)
//   glow        = a neon line: soft glow around a bright core
//   eraser      = wipes whole lines it touches (not a drawn line itself)
export type Brush = "pen" | "arrow" | "highlighter" | "glow";
export type Tool = Brush | "eraser";
export type BrushStrokeData = { color: string; width: number; points: number[]; brush?: Brush };

type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];
const TOOLS: { id: Tool; icon: IconName; label: string }[] = [
  { id: "pen", icon: "pen", label: "Pen" },
  { id: "arrow", icon: "arrow-top-right-thin", label: "Arrow" },
  { id: "highlighter", icon: "marker", label: "Highlighter" },
  { id: "glow", icon: "shimmer", label: "Glow" },
  { id: "eraser", icon: "eraser", label: "Eraser" },
];

// Points (x,y,x,y...) in the drawing's own units -> an SVG path, scaled by sx / sy.
export function pathFor(points: number[], sx = 1, sy = 1) {
  if (points.length < 2) return "";
  let d = `M ${points[0] * sx} ${points[1] * sy}`;
  if (points.length === 2) d += ` L ${points[0] * sx + 0.5} ${points[1] * sy}`; // a dot
  for (let i = 2; i < points.length; i += 2) d += ` L ${points[i] * sx} ${points[i + 1] * sy}`;
  return d;
}

// The arrow head at the end: two short lines along the last direction drawn.
function arrowHead(points: number[], sx: number, sy: number, w: number) {
  const n = points.length;
  if (n < 4) return "";
  const x2 = points[n - 2] * sx;
  const y2 = points[n - 1] * sy;
  // look back a little for a steady direction
  const back = Math.max(0, n - 10);
  const x1 = points[back] * sx;
  const y1 = points[back + 1] * sy;
  const a = Math.atan2(y2 - y1, x2 - x1);
  const len = Math.max(w * 3, 14);
  const p = (da: number) => `${x2 - len * Math.cos(a - da)} ${y2 - len * Math.sin(a - da)}`;
  return `M ${p(0.5)} L ${x2} ${y2} L ${p(-0.5)}`;
}

// One line, drawn the way its tool looks. sx / sy turn its units into the
// SVG's (the width scales with sx).
export function BrushStroke({ s, sx = 1, sy = 1 }: { s: BrushStrokeData; sx?: number; sy?: number }) {
  const d = pathFor(s.points, sx, sy);
  const w = s.width * sx;
  switch (s.brush) {
    case "highlighter":
      return (
        <Path d={d} stroke={s.color} strokeWidth={w * 2.2} strokeOpacity={0.38} strokeLinecap="butt" strokeLinejoin="round" fill="none" />
      );
    case "glow": {
      // Like a real neon tube: a wide soft haze that fades out in steps, the
      // colour itself, then a near-white hot core tinted with the colour.
      const line = { d, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, fill: "none" };
      return (
        <G>
          <Path {...line} stroke={s.color} strokeWidth={w * 5} strokeOpacity={0.05} />
          <Path {...line} stroke={s.color} strokeWidth={w * 3.6} strokeOpacity={0.08} />
          <Path {...line} stroke={s.color} strokeWidth={w * 2.5} strokeOpacity={0.14} />
          <Path {...line} stroke={s.color} strokeWidth={w * 1.7} strokeOpacity={0.3} />
          <Path {...line} stroke={s.color} strokeWidth={w * 1.1} strokeOpacity={0.85} />
          <Path {...line} stroke={tint(s.color, 0.75)} strokeWidth={w * 0.55} />
        </G>
      );
    }
    case "arrow":
      return (
        <G>
          <Path d={d} stroke={s.color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <Path
            d={arrowHead(s.points, sx, sy, w)}
            stroke={s.color}
            strokeWidth={w}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </G>
      );
    default:
      return <Path d={d} stroke={s.color} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" fill="none" />;
  }
}

// A colour mixed with white (0 = the colour, 1 = white): the neon's hot core.
function tint(hex: string, amount: number) {
  const n = parseInt(hex.replace("#", "").slice(0, 6), 16);
  if (Number.isNaN(n)) return "#FFFFFF";
  const mix = (c: number) => Math.round(c + (255 - c) * amount);
  return `rgb(${mix((n >> 16) & 255)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`;
}

// Does the eraser at (x, y) touch this line? (same units as its points)
export function strokeTouched(s: BrushStrokeData, x: number, y: number, radius: number) {
  const r = radius + s.width / 2;
  for (let i = 0; i < s.points.length; i += 2) {
    const dx = s.points[i] - x;
    const dy = s.points[i + 1] - y;
    if (dx * dx + dy * dy <= r * r) return true;
  }
  return false;
}

// The row of tools.
export function ToolPicker({ tool, onTool, color }: { tool: Tool; onTool: (t: Tool) => void; color: string }) {
  return (
    <View style={styles.tools}>
      {TOOLS.map((t) => {
        const on = tool === t.id;
        return (
          <Pressable
            key={t.id}
            onPress={() => onTool(t.id)}
            style={[styles.tool, on && styles.toolOn]}
            hitSlop={4}
            accessibilityLabel={t.label}
          >
            <MaterialCommunityIcons
              name={t.icon}
              size={20}
              color={on ? (t.id === "eraser" ? "#FFFFFF" : color) : "rgba(255,255,255,0.75)"}
            />
            {on ? <Text style={styles.toolText}>{t.label}</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

// Size: a wedge-shaped line (thin on the left, thick on the right). Drag
// along it; the dot at your finger shows the size in your colour.
export function SizeSlider({
  value,
  min,
  max,
  color,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  color: string;
  onChange: (v: number) => void;
}) {
  const [w, setW] = useState(1);
  const origin = useRef(0); // the slider's left edge on screen (pageX)
  const f = (value - min) / (max - min);
  const set = (x: number) => onChange(Math.round(min + Math.max(0, Math.min(1, x / w)) * (max - min)));
  const dot = 8 + f * 22;
  return (
    <View
      style={styles.slider}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      // measure from the slider's own left edge (pageX), so it works whatever is under the finger
      onResponderGrant={(e) => {
        origin.current = e.nativeEvent.pageX - e.nativeEvent.locationX;
        set(e.nativeEvent.locationX);
      }}
      onResponderMove={(e) => set(e.nativeEvent.pageX - origin.current)}
      onResponderTerminationRequest={() => false} // keep the drag (the drawing surface under it would take it)
      accessibilityLabel="Brush size"
    >
      <Svg width="100%" height={30} pointerEvents="none">
        <Polygon points={`0,15 ${w},4 ${w},26`} fill="rgba(255,255,255,0.28)" />
      </Svg>
      <View
        pointerEvents="none"
        style={[
          styles.thumb,
          { left: f * w - dot / 2, top: (30 - dot) / 2, width: dot, height: dot, borderRadius: dot / 2, backgroundColor: color },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  tools: {
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
  },
  tool: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 32,
    minWidth: 32,
    paddingHorizontal: 6,
    borderRadius: 16,
    justifyContent: "center",
  },
  toolOn: {
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  toolText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
  },
  slider: {
    flex: 1,
    height: 30,
    justifyContent: "center",
  },
  thumb: {
    position: "absolute",
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
});
