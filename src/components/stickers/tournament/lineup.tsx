import { G, Text as SvgText } from "react-native-svg";

import { Pitch } from "@/components/stickers/overlay/pitch";
import type { Sport } from "@/lib/turfs";

import { STICKER_FONT } from "@/components/stickers/sticker-font";
export type LineupData = {
  seed: string;
  sport: Sport;
  lengthM: number; // the tournament turf's real size
  widthM: number;
  players: number; // your team's real number of players
  teamName: string;
};

type Box = { x: number; y: number; width: number; height: number };
type Spot = { u: number; v: number }; // u along the length (0 = your goal line), v across (0..1)

// Your team lined up on the real turf in that sport's shape: a keeper and
// lines (football / hockey), a fielding ring (cricket), 2-1-2 (basketball),
// two rows by the net (volleyball), doubles (badminton / tennis / pickleball),
// a line at the baulk (kabaddi). You, the captain, glow. The other half waits
// for the opponent.
export function Lineup({ data, box }: { data: LineupData; box: Box }) {
  const n = Math.max(1, Math.min(data.players, 30));
  const spots = formation(data.sport, n);
  const labelY = box.y + box.height + 46;

  return (
    <G>
      <Pitch
        sport={data.sport}
        lengthM={data.lengthM}
        widthM={data.widthM}
        players={n}
        capacity={n}
        seed={data.seed}
        box={box}
        positions={spots}
      />
      <SvgText fontFamily={STICKER_FONT} x={box.x + box.width * 0.25} y={labelY} fontSize={34} fontWeight="900" textAnchor="middle" fill="#C6FF00" letterSpacing={3}>
        {data.teamName.toUpperCase().slice(0, 14)}
      </SvgText>
      <SvgText fontFamily={STICKER_FONT} x={box.x + box.width * 0.75} y={labelY} fontSize={34} fontWeight="900" textAnchor="middle" fill="#FFFFFF" fillOpacity={0.55} letterSpacing={3}>
        OPPONENT ?
      </SvgText>
    </G>
  );
}

// Spots for n players in the sport's usual shape. Index 0 is you (the captain).
export function formation(sport: Sport, n: number): Spot[] {
  switch (sport) {
    case "cricket": {
      // Bowler and keeper by the pitch, everyone else on a ring around it.
      const spots: Spot[] = [{ u: 0.42, v: 0.5 }];
      if (n > 1) spots.push({ u: 0.6, v: 0.5 });
      const ring = n - spots.length;
      for (let i = 0; i < ring; i++) {
        const a = (i / Math.max(1, ring)) * Math.PI * 2 + Math.PI / 5;
        spots.push({ u: 0.5 + Math.cos(a) * 0.34, v: 0.5 + Math.sin(a) * 0.36 });
      }
      return spots;
    }
    case "basketball": // 2-1-2: you at the top of the key
      return lines(n, [[0.4, [0.5]], [0.26, [0.25, 0.75]], [0.12, [0.3, 0.7]]]);
    case "volleyball": // front row by the net, back row behind
      return lines(n, [[0.42, [0.5, 0.2, 0.8]], [0.22, [0.2, 0.5, 0.8]]]);
    case "badminton":
    case "tennis":
    case "pickleball": // singles in the middle; doubles front and back, side by side
      return n === 1 ? [{ u: 0.28, v: 0.5 }] : lines(n, [[0.34, [0.3]], [0.16, [0.7]]]);
    case "kabaddi": {
      // A chain across the court, just inside the baulk line.
      return Array.from({ length: n }, (_, i) => ({ u: 0.3 + (i % 2) * 0.05, v: (i + 0.5) / n }));
    }
    default: {
      // Football / hockey: keeper (index 1) at the goal, captain up front,
      // the rest in defence / midfield / attack lines.
      const outfield = n - 1;
      const def = Math.ceil(outfield * 0.4);
      const mid = Math.ceil((outfield - def) * 0.6);
      const att = outfield - def - mid;
      const row = (count: number, u: number) => Array.from({ length: count }, (_, i) => ({ u, v: (i + 1) / (count + 1) }));
      const field = [...row(att, 0.42), ...row(mid, 0.3), ...row(def, 0.18)];
      const keeper = { u: 0.05, v: 0.5 };
      return n === 1 ? [keeper] : [field[0], keeper, ...field.slice(1)];
    }
  }
}

// Fill rows of fixed spots (u, list of v) in order (so index 0, you, gets the
// first one), then spread any extra players over your half.
function lines(n: number, rows: [number, number[]][]): Spot[] {
  const spots: Spot[] = [];
  for (const [u, vs] of rows) for (const v of vs) spots.push({ u, v });
  const extra = Math.max(0, n - spots.length);
  for (let i = 0; i < extra; i++) spots.push({ u: 0.08 + (i % 3) * 0.12, v: 0.15 + Math.floor(i / 3) * 0.2 });
  return spots.slice(0, n);
}
