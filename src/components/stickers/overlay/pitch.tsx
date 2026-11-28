import { Circle, G, Line, Path, Rect } from "react-native-svg";

import { seededRandom } from "@/lib/sticker-art";
import type { Sport } from "@/lib/turfs";

type Props = {
  sport: Sport;
  lengthM: number; // real turf size from the database
  widthM: number;
  players: number; // filled dots (people in the game)
  capacity: number; // total dots (filled + open spots)
  seed: string;
  box: { x: number; y: number; width: number; height: number }; // where to draw
  // Optional exact spots (u along the length, v across, both 0..1), e.g. a
  // team's formation. Without it, dots are spread over the field.
  positions?: { u: number; v: number }[];
};

const LIME = "#C6FF00";

// The actual turf seen from above: its real length x width, the markings of
// its sport, and one dot per player. Filled = playing, hollow = an open
// spot, and the glowing one is you.
export function Pitch({ sport, lengthM, widthM, players, capacity, seed, box, positions }: Props) {
  // Fit the real proportions inside the box.
  const ratio = Math.max(1, lengthM / Math.max(1, widthM));
  let w = box.width;
  let h = w / ratio;
  if (h > box.height) {
    h = box.height;
    w = h * ratio;
  }
  const x0 = box.x + (box.width - w) / 2;
  const y0 = box.y + (box.height - h) / 2;
  const m = w / lengthM; // pixels per metre
  const cx = x0 + w / 2;
  const cy = y0 + h / 2;

  // Player dots on a grid across the field, nudged a little (from the seed) so
  // they look like people, not a spreadsheet. Cricket keeps the pitch strip clear.
  const total = Math.min(Math.max(capacity, players), 30);
  const cols = Math.ceil(Math.sqrt(total * ratio));
  const rows = Math.ceil(total / cols);
  const cellW = w / cols;
  const cellH = h / rows;
  const rand = seededRandom(`pitch:${seed}`);
  const dotR = Math.max(10, Math.min(22, Math.min(cellW, cellH) / 4.5));
  const dots = positions
    ? positions.map((p) => ({ x: x0 + p.u * w, y: y0 + p.v * h }))
    : Array.from({ length: total }, (_, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    let dx = x0 + cellW * (col + 0.5) + (rand() - 0.5) * cellW * 0.45;
    const dy = y0 + cellH * (row + 0.5) + (rand() - 0.5) * cellH * 0.45;
    if (sport === "cricket" && Math.abs(dx - cx) < m * 3) dx += (dx < cx ? -1 : 1) * m * 3.5;
    return { x: dx, y: dy };
  });

  return (
    <G>
      {/* Field */}
      <Rect x={x0} y={y0} width={w} height={h} rx={14} fill={LIME} fillOpacity={0.08} stroke={LIME} strokeWidth={6} />

      {sport !== "football" && sport !== "cricket" ? (
        <OtherMarkings sport={sport} x0={x0} y0={y0} w={w} h={h} m={m} cx={cx} cy={cy} />
      ) : sport === "football" ? (
        <G stroke={LIME} strokeWidth={4} strokeOpacity={0.85} fill="none">
          <Line x1={cx} y1={y0} x2={cx} y2={y0 + h} />
          <Circle cx={cx} cy={cy} r={Math.min(9.15 * m, h * 0.22)} />
          <Circle cx={cx} cy={cy} r={6} fill={LIME} />
          {/* Penalty areas, scaled to the turf (small turfs get small boxes). */}
          <Rect x={x0} y={cy - Math.min(40.3 * m, h * 0.6) / 2} width={Math.min(16.5 * m, w * 0.17)} height={Math.min(40.3 * m, h * 0.6)} />
          <Rect x={x0 + w - Math.min(16.5 * m, w * 0.17)} y={cy - Math.min(40.3 * m, h * 0.6) / 2} width={Math.min(16.5 * m, w * 0.17)} height={Math.min(40.3 * m, h * 0.6)} />
          {/* Goals */}
          <Rect x={x0 - 18} y={cy - h * 0.1} width={18} height={h * 0.2} strokeWidth={5} />
          <Rect x={x0 + w} y={cy - h * 0.1} width={18} height={h * 0.2} strokeWidth={5} />
        </G>
      ) : (
        <G>
          {/* Inner boundary and the 22-yard pitch strip with creases and stumps. */}
          <Rect x={x0 + w * 0.05} y={y0 + h * 0.06} width={w * 0.9} height={h * 0.88} rx={40} fill="none" stroke={LIME} strokeWidth={3} strokeOpacity={0.5} strokeDasharray="14 12" />
          <Rect x={cx - Math.min(20.12 * m, w * 0.55) / 2} y={cy - Math.max(3.05 * m, 18) / 2} width={Math.min(20.12 * m, w * 0.55)} height={Math.max(3.05 * m, 18)} fill="#E8D9A8" fillOpacity={0.55} stroke={LIME} strokeWidth={3} />
          {[-1, 1].map((side) => {
            const ex = cx + (side * Math.min(20.12 * m, w * 0.55)) / 2;
            return (
              <G key={side}>
                <Line x1={ex - side * 14} y1={cy - 26} x2={ex - side * 14} y2={cy + 26} stroke="#FFFFFF" strokeWidth={4} />
                {[-8, 0, 8].map((o) => (
                  <Circle key={o} cx={ex} cy={cy + o} r={3.5} fill="#FFFFFF" />
                ))}
              </G>
            );
          })}
        </G>
      )}

      {/* Players: hollow = open spot, filled = playing, glowing lime = you. */}
      {dots.map((d, i) => {
        if (i >= players) {
          return <Circle key={i} cx={d.x} cy={d.y} r={dotR} fill="none" stroke="#FFFFFF" strokeOpacity={0.85} strokeWidth={4} strokeDasharray="6 5" />;
        }
        if (i === 0) {
          return (
            <G key={i}>
              <Circle cx={d.x} cy={d.y} r={dotR * 2.1} fill={LIME} fillOpacity={0.25} />
              <Circle cx={d.x} cy={d.y} r={dotR * 1.25} fill={LIME} stroke="#0B0B0B" strokeWidth={4} />
            </G>
          );
        }
        return <Circle key={i} cx={d.x} cy={d.y} r={dotR} fill="#FFFFFF" stroke="#0B0B0B" strokeWidth={3} />;
      })}
    </G>
  );
}

type MarkProps = { sport: Sport; x0: number; y0: number; w: number; h: number; m: number; cx: number; cy: number };

// Simple, recognisable markings for the other sports (sizes in metres, kept
// inside the drawn turf so small courts still look right).
function OtherMarkings({ sport, x0, y0, w, h, m, cx, cy }: MarkProps) {
  const line = { stroke: LIME, strokeWidth: 4, strokeOpacity: 0.85, fill: "none" } as const;
  const clampX = (metres: number, share: number) => Math.min(metres * m, w * share);

  // Net sports: a net across the middle, a service line on each side, and a
  // centre line from each service line to the back.
  if (sport === "badminton" || sport === "tennis" || sport === "pickleball" || sport === "volleyball") {
    const service = { badminton: 1.98, tennis: 6.4, pickleball: 2.13, volleyball: 3 }[sport];
    const sx = clampX(service, 0.3);
    return (
      <G {...line}>
        <Line x1={cx - sx} y1={y0} x2={cx - sx} y2={y0 + h} />
        <Line x1={cx + sx} y1={y0} x2={cx + sx} y2={y0 + h} />
        {sport !== "volleyball" ? (
          <>
            <Line x1={x0} y1={cy} x2={cx - sx} y2={cy} />
            <Line x1={cx + sx} y1={cy} x2={x0 + w} y2={cy} />
          </>
        ) : null}
        {/* The net */}
        <Line x1={cx} y1={y0 - 14} x2={cx} y2={y0 + h + 14} stroke="#FFFFFF" strokeWidth={7} strokeOpacity={1} strokeDasharray="10 6" />
      </G>
    );
  }

  if (sport === "basketball") {
    const keyW = clampX(5.8, 0.22);
    const keyH = Math.min(4.9 * m, h * 0.4);
    return (
      <G {...line}>
        <Line x1={cx} y1={y0} x2={cx} y2={y0 + h} />
        <Circle cx={cx} cy={cy} r={Math.min(1.8 * m, h * 0.18)} />
        <Rect x={x0} y={cy - keyH / 2} width={keyW} height={keyH} />
        <Rect x={x0 + w - keyW} y={cy - keyH / 2} width={keyW} height={keyH} />
        <Circle cx={x0 + keyW} cy={cy} r={keyH / 2} />
        <Circle cx={x0 + w - keyW} cy={cy} r={keyH / 2} />
      </G>
    );
  }

  if (sport === "kabaddi") {
    const baulk = clampX(3.75, 0.3);
    const bonus = clampX(4.75, 0.4);
    return (
      <G {...line}>
        <Line x1={cx} y1={y0} x2={cx} y2={y0 + h} strokeWidth={6} />
        <Line x1={cx - baulk} y1={y0} x2={cx - baulk} y2={y0 + h} />
        <Line x1={cx + baulk} y1={y0} x2={cx + baulk} y2={y0 + h} />
        <Line x1={cx - bonus} y1={y0} x2={cx - bonus} y2={y0 + h} strokeDasharray="12 10" />
        <Line x1={cx + bonus} y1={y0} x2={cx + bonus} y2={y0 + h} strokeDasharray="12 10" />
      </G>
    );
  }

  // Hockey: halfway line, centre spot and a shooting "D" at each end.
  const dR = Math.min(14.63 * m, h * 0.45, w * 0.2);
  return (
    <G {...line}>
      <Line x1={cx} y1={y0} x2={cx} y2={y0 + h} />
      <Circle cx={cx} cy={cy} r={6} fill={LIME} />
      <Path d={`M ${x0} ${cy - dR} A ${dR} ${dR} 0 0 1 ${x0} ${cy + dR}`} />
      <Path d={`M ${x0 + w} ${cy - dR} A ${dR} ${dR} 0 0 0 ${x0 + w} ${cy + dR}`} />
      <Rect x={x0 - 14} y={cy - h * 0.06} width={14} height={h * 0.12} strokeWidth={5} />
      <Rect x={x0 + w} y={cy - h * 0.06} width={14} height={h * 0.12} strokeWidth={5} />
    </G>
  );
}
