import { Circle, G, Line, Path, Rect, Text as SvgText } from "react-native-svg";

import { STICKER_FONT } from "@/components/stickers/sticker-font";
export type BracketData = {
  leaves: { label: string | null; isMe: boolean }[]; // first-round spots, in signup order (null = open)
  color: string; // tournament type colour
  roundLabel: string; // "Round of 8", or "Round of 32 · your 16"
};

type Box = { x: number; y: number; width: number; height: number };

const LIME = "#C6FF00";
const GOLD = "#FFD54A";

// "Road to the trophy": a two-sided knockout bracket. The real registered
// teams fill the first round in signup order; your team glows and a lime path
// runs from it through every round to the trophy in the middle.
export function Bracket({ data, box }: { data: BracketData; box: Box }) {
  const L = data.leaves.length; // a power of two, 2..16
  const perSide = L / 2;
  const levels = Math.round(Math.log2(perSide)) + 1; // leaves .. side finalist
  const myIndex = data.leaves.findIndex((l) => l.isMe);

  // Sizes chosen so names stay readable on a phone story (a 1080 px wide image).
  const trophyHalf = Math.min(100, box.width * 0.11);
  const sideW = box.width / 2 - trophyHalf;
  const leafW = levels === 1 ? sideW * 0.8 : sideW * (levels === 2 ? 0.6 : 0.52);
  const colW = levels === 1 ? 0 : (sideW - leafW) / (levels - 1);
  const rowH = box.height / perSide;
  const pillH = Math.min(64, rowH * 0.6);
  const font = Math.min(32, pillH * 0.5);
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;

  // Where node i of level j sits on the left side (right side is mirrored).
  const nodeY = (j: number, i: number) => box.y + ((i + 0.5) * box.height) / (perSide / 2 ** j);
  const nodeLeft = (j: number) => (j === 0 ? box.x : box.x + leafW + (j - 1) * colW + colW * 0.15);
  const nodeW = (j: number) => (j === 0 ? leafW - 14 : Math.min(colW * 0.7, 74));
  const mirror = (x: number, w: number) => box.x + box.width - (x - box.x) - w;

  // Is node i of level j (on side `side`) on my path to the final?
  const onMyPath = (side: 0 | 1, j: number, i: number) =>
    myIndex >= 0 && Math.floor(myIndex / perSide) === side && Math.floor((myIndex % perSide) / 2 ** j) === i;

  const sides: (0 | 1)[] = [0, 1];
  return (
    <G>
      {sides.map((side) =>
        Array.from({ length: levels }, (_, j) => {
          const count = perSide / 2 ** j;
          return Array.from({ length: count }, (_, i) => {
            const w = nodeW(j);
            const leftX = nodeLeft(j);
            const x = side === 0 ? leftX : mirror(leftX, w);
            const y = nodeY(j, i);
            const mine = onMyPath(side, j, i);
            const leaf = j === 0 ? data.leaves[side * perSide + i] : null;

            // Line from this node towards the next round (or the trophy).
            const fromX = side === 0 ? x + w : x;
            const toX =
              j === levels - 1
                ? side === 0 ? cx - trophyHalf * 0.75 : cx + trophyHalf * 0.75
                : side === 0 ? nodeLeft(j + 1) : mirror(nodeLeft(j + 1), nodeW(j + 1)) + nodeW(j + 1);
            const midX = (fromX + toX) / 2;
            const parentY = j === levels - 1 ? cy : nodeY(j + 1, Math.floor(i / 2));
            const stroke = mine ? LIME : "#FFFFFF";

            return (
              <G key={`${side}-${j}-${i}`}>
                {mine ? (
                  <Path d={`M ${fromX} ${y} H ${midX} V ${parentY} H ${toX}`} stroke={LIME} strokeOpacity={0.3} strokeWidth={16} fill="none" />
                ) : null}
                <Path
                  d={`M ${fromX} ${y} H ${midX} V ${parentY} H ${toX}`}
                  stroke={stroke}
                  strokeOpacity={mine ? 1 : 0.45}
                  strokeWidth={mine ? 6 : 3}
                  fill="none"
                />
                {j === 0 ? (
                  // First round: a pill with the team's name (or "Open").
                  <>
                    <Rect
                      x={x}
                      y={y - pillH / 2}
                      width={w}
                      height={pillH}
                      rx={pillH / 2}
                      fill={leaf?.isMe ? LIME : leaf?.label ? "#161616" : "none"}
                      fillOpacity={leaf?.isMe ? 1 : 0.85}
                      stroke={leaf?.isMe ? LIME : "#FFFFFF"}
                      strokeOpacity={leaf?.label ? 0.8 : 0.4}
                      strokeWidth={leaf?.isMe ? 4 : 2.5}
                      strokeDasharray={leaf?.label ? undefined : "8 6"}
                    />
                    <SvgText fontFamily={STICKER_FONT}
                      x={x + w / 2}
                      y={y + nameFont(leaf?.label ?? "Open", w, font) * 0.36}
                      fontSize={nameFont(leaf?.label ?? "Open", w, font)}
                      fontWeight={leaf?.isMe ? "900" : "700"}
                      textAnchor="middle"
                      fill={leaf?.isMe ? "#0B0B0B" : leaf?.label ? "#FFFFFF" : "#8A8A8A"}
                    >
                      {fit(leaf?.label ?? "Open", w, nameFont(leaf?.label ?? "Open", w, font))}
                    </SvgText>
                  </>
                ) : (
                  // Later rounds: still to be played.
                  <>
                    <Rect
                      x={x}
                      y={y - pillH / 2}
                      width={w}
                      height={pillH}
                      rx={pillH / 2}
                      fill={mine ? LIME : "none"}
                      fillOpacity={mine ? 0.18 : 0}
                      stroke={mine ? LIME : "#FFFFFF"}
                      strokeOpacity={mine ? 1 : 0.4}
                      strokeWidth={mine ? 4 : 2.5}
                      strokeDasharray={mine ? undefined : "8 6"}
                    />
                    <SvgText fontFamily={STICKER_FONT} x={x + w / 2} y={y + font * 0.36} fontSize={font} fontWeight="900" textAnchor="middle" fill={mine ? LIME : "#8A8A8A"}>
                      ?
                    </SvgText>
                  </>
                )}
              </G>
            );
          });
        })
      )}

      {/* The trophy in the middle */}
      <Trophy cx={cx} cy={cy} size={trophyHalf * 1.5} />
      <SvgText fontFamily={STICKER_FONT} x={cx} y={cy - trophyHalf * 1.25} fontSize={Math.min(30, trophyHalf * 0.5)} fontWeight="900" textAnchor="middle" fill={data.color} letterSpacing={3}>
        FINAL
      </SvgText>
      <SvgText fontFamily={STICKER_FONT} x={cx} y={box.y + box.height + 44} fontSize={30} fontWeight="800" textAnchor="middle" fill="#FFFFFF" fillOpacity={0.8} letterSpacing={2}>
        {data.roundLabel.toUpperCase()}
      </SvgText>
    </G>
  );
}

// A gold cup with handles on a base.
function Trophy({ cx, cy, size }: { cx: number; cy: number; size: number }) {
  const k = size / 100;
  const P = (x: number, y: number) => `${cx + x * k} ${cy + y * k}`;
  return (
    <G>
      <Circle cx={cx} cy={cy - 8 * k} r={70 * k} fill={GOLD} fillOpacity={0.18} />
      <Path d={`M ${P(-34, -44)} H ${cx + 34 * k} V ${cy - 14 * k} C ${P(34, 12)} ${P(16, 22)} ${P(0, 22)} C ${P(-16, 22)} ${P(-34, 12)} ${P(-34, -14)} Z`} fill={GOLD} stroke="#0B0B0B" strokeWidth={3 * k} />
      <Path d={`M ${P(-34, -34)} C ${P(-60, -34)} ${P(-58, 0)} ${P(-30, 4)}`} stroke={GOLD} strokeWidth={7 * k} fill="none" />
      <Path d={`M ${P(34, -34)} C ${P(60, -34)} ${P(58, 0)} ${P(30, 4)}`} stroke={GOLD} strokeWidth={7 * k} fill="none" />
      <Rect x={cx - 7 * k} y={cy + 22 * k} width={14 * k} height={16 * k} fill={GOLD} />
      <Rect x={cx - 26 * k} y={cy + 38 * k} width={52 * k} height={12 * k} rx={3 * k} fill={GOLD} stroke="#0B0B0B" strokeWidth={3 * k} />
      <Line x1={cx - 20 * k} y1={cy - 30 * k} x2={cx - 20 * k} y2={cy + 2 * k} stroke="#FFFFFF" strokeOpacity={0.5} strokeWidth={5 * k} strokeLinecap="round" />
    </G>
  );
}

// A name's font size: as big as `max`, smaller for long names so the whole
// name fits the pill, but never below 70% of `max` (then it gets shortened).
function nameFont(text: string, width: number, max: number): number {
  const fits = (width - 16) / (Math.max(1, text.length) * 0.6);
  return Math.max(max * 0.7, Math.min(max, fits));
}

// Shorten a name so it fits in a pill `width` wide at `font` size.
function fit(text: string, width: number, font: number): string {
  const max = Math.max(3, Math.floor((width - 16) / (font * 0.6)));
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
