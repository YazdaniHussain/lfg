import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, Ellipse, G, Path, RadialGradient, Rect, Stop, Text as SvgText } from "react-native-svg";

import { STICKER_FONT } from "@/components/stickers/sticker-font";
import { Bow, burst, heartPath, sparkle, WireBall } from "@/components/stickers/styled/style-parts";
import { seededRandom } from "@/lib/sticker-art";
import { CHERRY, CYAN, LIME, PINK, type StickerStyleId } from "@/lib/sticker-styles";

// The style's little objects, stuck on message bubbles like stickers on a
// laptop: chrome balls and sparkles, acid smileys, "LFG!" bursts, pixel
// hearts... Which message gets one, which one, which corner and how tilted is
// picked by a seeded random from the message id, so every message keeps its
// own decoration on every phone and every reload. About half the messages get
// one, so the chat stays readable. All drawn in a 100 x 100 box.

const SIZE = 34;

// ---------- the pieces ----------
const ballGradient = (
  <Defs>
    <RadialGradient id="bd-ball" cx="35%" cy="30%" r="75%">
      <Stop offset="0" stopColor="#FFFFFF" />
      <Stop offset="0.45" stopColor="#B9C0C9" />
      <Stop offset="0.72" stopColor="#3A3F47" />
      <Stop offset="1" stopColor="#DFE3E8" />
    </RadialGradient>
    <RadialGradient id="bd-glow" cx="50%" cy="50%" r="50%">
      <Stop offset="0" stopColor="#B79CFF" stopOpacity="0.9" />
      <Stop offset="1" stopColor="#B79CFF" stopOpacity="0" />
    </RadialGradient>
  </Defs>
);

// A tiny picture from rows of "X" (pixel art), drawn as squares.
function Pixels({ rows, color, shadow }: { rows: string[]; color: string; shadow?: string }) {
  const cell = 100 / Math.max(rows.length, rows[0].length);
  const cells: ReactNode[] = [];
  rows.forEach((row, y) =>
    [...row].forEach((c, x) => {
      if (c !== "X") return;
      if (shadow)
        cells.push(
          <Rect key={`s${x}-${y}`} x={x * cell + cell * 0.35} y={y * cell + cell * 0.35} width={cell} height={cell} fill={shadow} />
        );
      cells.push(<Rect key={`${x}-${y}`} x={x * cell} y={y * cell} width={cell + 0.5} height={cell + 0.5} fill={color} />);
    })
  );
  return <G>{cells}</G>;
}

const HEART = [".XX.XX.", "XXXXXXX", "XXXXXXX", ".XXXXX.", "..XXX..", "...X..."];
const STAR = ["...X...", "..XXX..", "XXXXXXX", ".XXXXX.", "..XXX..", ".XX.XX.", ".X...X."];
const BOLT = ["...XX", "..XX.", ".XXXX", "..XX.", ".XX..", "XX..."];

export const STYLE_PIECES: Record<StickerStyleId, (() => ReactNode)[]> = {
  chrome: [
    () => <Path d={sparkle(50, 50, 46)} fill="#FFFFFF" />,
    () => (
      <G>
        <Circle cx={48} cy={52} r={38} fill="url(#bd-ball)" />
        <Path d={sparkle(82, 18, 16)} fill={LIME} />
      </G>
    ),
    () => (
      <G>
        <Path d={sparkle(38, 58, 34)} fill={LIME} />
        <Path d={sparkle(80, 20, 18)} fill="#FFFFFF" />
      </G>
    ),
  ],
  acid: [
    () => (
      <G transform="translate(50 50) scale(0.38) translate(-50 -50)">
        <WireBall cx={50} cy={50} r={110} />
      </G>
    ),
    // the acid smiley
    () => (
      <G>
        <Circle cx={50} cy={50} r={42} fill={LIME} stroke="#000" strokeWidth={5} />
        <Ellipse cx={36} cy={40} rx={5} ry={9} fill="#000" />
        <Ellipse cx={64} cy={40} rx={5} ry={9} fill="#000" />
        <Path d="M 27 58 Q 50 82 73 58" stroke="#000" strokeWidth={6} fill="none" strokeLinecap="round" />
      </G>
    ),
    () => (
      <G stroke={LIME} strokeWidth={7} strokeLinecap="round">
        <Path d="M 30 18 V 46 M 16 32 H 44" />
        <Path d="M 72 52 V 84 M 56 68 H 88" />
      </G>
    ),
  ],
  brutal: [
    () => (
      <G>
        <Path d={burst(54, 54, 44)} fill="#000" />
        <Path d={burst(48, 48, 44)} fill="#FFFFFF" stroke="#000" strokeWidth={4} />
        <SvgText fontFamily={STICKER_FONT} x={48} y={55} fontSize={20} fontWeight="900" textAnchor="middle" fill="#000">
          LFG!
        </SvgText>
      </G>
    ),
    () => (
      <G>
        <Path d={burst(54, 54, 44, 10)} fill="#000" />
        <Path d={burst(48, 48, 44, 10)} fill={LIME} stroke="#000" strokeWidth={4} />
        <SvgText fontFamily={STICKER_FONT} x={48} y={56} fontSize={24} fontWeight="900" textAnchor="middle" fill="#000">
          GO!
        </SvgText>
      </G>
    ),
    // a strip of tape
    () => (
      <Rect x={6} y={36} width={88} height={28} fill="#FFFFFF" opacity={0.85} stroke="#000" strokeWidth={2} transform="rotate(-20 50 50)" />
    ),
  ],
  aura: [
    () => (
      <G>
        <Circle cx={50} cy={50} r={50} fill="url(#bd-glow)" />
        <Path d={sparkle(50, 50, 30)} fill="#FFFFFF" />
      </G>
    ),
    () => (
      <G>
        <Path d={sparkle(36, 60, 26)} fill="#FFFFFF" />
        <Path d={sparkle(76, 26, 14)} fill="#FFE3F1" />
      </G>
    ),
    () => (
      <G>
        <Circle cx={50} cy={50} r={50} fill="url(#bd-glow)" />
        <Circle cx={50} cy={50} r={10} fill="#FFFFFF" />
      </G>
    ),
  ],
  swiss: [
    () => <Rect x={22} y={22} width={56} height={56} fill="#E8322B" />,
    () => <Circle cx={50} cy={50} r={30} fill="#0B0B0B" />,
    () => (
      <G>
        <Rect x={10} y={30} width={80} height={40} fill="#0B0B0B" />
        <SvgText fontFamily={STICKER_FONT} x={50} y={60} fontSize={28} fontWeight="700" textAnchor="middle" fill="#F2F1EC">
          07
        </SvgText>
      </G>
    ),
  ],
  sort: [
    // glitch streaks
    () => (
      <G>
        {[LIME, PINK, "#FFFFFF", CYAN, PINK].map((c, i) => (
          <Rect key={i} x={(i * 17) % 40} y={14 + i * 16} width={50 + ((i * 23) % 40)} height={8} fill={c} />
        ))}
      </G>
    ),
    () => (
      <G>
        {[CYAN, "#FFFFFF", LIME].map((c, i) => (
          <Rect key={i} x={10 + i * 10} y={30 + i * 14} width={80 - i * 20} height={10} fill={c} />
        ))}
      </G>
    ),
  ],
  love: [
    () => <Bow cx={50} cy={40} s={0.78} />,
    () => <Path d={heartPath(50, 52, 30)} fill="none" stroke={CHERRY} strokeWidth={6} />,
    () => (
      <G>
        <Path d={heartPath(44, 56, 28)} fill={CHERRY} />
        <Path d={sparkle(80, 20, 14)} fill="#FFFFFF" />
      </G>
    ),
    // two cherries on one stem
    () => (
      <G>
        <Path d="M 32 66 Q 42 30 66 12 Q 58 40 68 64" stroke="#4E6B2A" strokeWidth={4} fill="none" strokeLinecap="round" />
        <Circle cx={30} cy={72} r={16} fill={CHERRY} />
        <Circle cx={68} cy={70} r={16} fill={CHERRY} />
        <Circle cx={25} cy={66} r={4} fill="#FFFFFF" opacity={0.6} />
        <Circle cx={63} cy={64} r={4} fill="#FFFFFF" opacity={0.6} />
      </G>
    ),
  ],
  pixel: [
    () => <Pixels rows={HEART} color={PINK} shadow="#120A24" />,
    () => <Pixels rows={STAR} color={LIME} shadow="#120A24" />,
    () => <Pixels rows={BOLT} color="#FFB347" shadow="#120A24" />,
  ],
};

// Where it goes: just outside a corner of the bubble.
const CORNERS = [
  { top: -SIZE / 2, left: -SIZE / 2.5 },
  { top: -SIZE / 2, right: -SIZE / 2.5 },
  { bottom: -SIZE / 3, left: -SIZE / 2.2 },
  { bottom: -SIZE / 3, right: -SIZE / 2.2 },
];

export type DecorPick = { piece: () => ReactNode; corner: (typeof CORNERS)[number]; tilt: number };

// Which decoration a message gets (null = none). Same message id = same answer, always.
// pieces = the theme's stickers; key = the theme's name (so each theme picks differently)
export function pickDecor(pieces: (() => ReactNode)[], key: string, seed: string, mine: boolean): DecorPick | null {
  const rand = seededRandom(`bubble:${key}:${seed}`);
  if (rand() > 0.5) return null; // about half the messages
  const piece = pieces[Math.floor(rand() * pieces.length)];
  // my bubble's bottom-right / their bubble's bottom-left is the "tail": not there
  const corners = CORNERS.filter((_, i) => i !== (mine ? 3 : 2));
  const corner = corners[Math.floor(rand() * corners.length)];
  const tilt = Math.round((rand() - 0.5) * 40);
  return { piece, corner, tilt };
}

// The row needs this much room around the bubble, or the swipe-to-reply wrapper cuts the sticker off.
export const DECOR_ROOM = SIZE / 2;

export function BubbleDecor({ pick }: { pick: DecorPick }) {
  return (
    <View pointerEvents="none" style={[styles.decor, pick.corner, { transform: [{ rotate: `${pick.tilt}deg` }] }]}>
      <Svg width={SIZE} height={SIZE} viewBox="0 0 100 100">
        {ballGradient}
        {pick.piece()}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  decor: {
    position: "absolute",
    width: SIZE,
    height: SIZE,
  },
});
