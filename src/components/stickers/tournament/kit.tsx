import { ClipPath, Defs, G, Path, Polygon, Rect, Text as SvgText } from "react-native-svg";

import { seededRandom } from "@/lib/sticker-art";
import type { Sport } from "@/lib/turfs";

import { STICKER_FONT } from "@/components/stickers/sticker-font";
export type KitData = {
  seed: string; // the entry id: every team gets its own kit
  color: string; // tournament type colour (main colour of the shirt)
  sport: Sport;
  name: string; // full team name (or @username), printed across the shoulders
  number: number; // your real signup order: the 3rd team to register wears 3
};

type Box = { x: number; y: number; width: number; height: number };

// Shirts are drawn in a 400 x 440 box (seen from the back), then scaled.
const SHIRTS: Record<"jersey" | "collar" | "vest" | "tee", string> = {
  // Football / hockey / kabaddi: short sleeves, round neck.
  jersey: "M128 18 C160 44 240 44 272 18 L378 64 L400 172 L326 188 L326 440 L74 440 L74 188 L0 172 L22 64 Z",
  // Cricket: longer sleeves and a collar (drawn on top).
  collar: "M132 14 C164 34 236 34 268 14 L370 56 L400 214 L328 226 L328 440 L72 440 L72 226 L0 214 L30 56 Z",
  // Basketball: a vest.
  vest: "M140 10 C160 64 240 64 260 10 L316 22 C318 96 334 126 362 146 L362 440 L38 440 L38 146 C66 126 82 96 84 22 Z",
  // Court sports: a fitted tee with short sleeves.
  tee: "M136 20 C164 42 236 42 264 20 L362 58 L388 146 L322 160 L322 440 L78 440 L78 160 L12 146 L38 58 Z",
};

function shirtFor(sport: Sport): keyof typeof SHIRTS {
  if (sport === "cricket") return "collar";
  if (sport === "basketball") return "vest";
  if (sport === "football" || sport === "hockey" || sport === "kabaddi") return "jersey";
  return "tee";
}

const SECONDS = ["#0B0B0B", "#FFFFFF", "#1E3A8A", "#7C4DFF", "#FF8A3D", "#00A88F", "#E11D48"];
const DESIGNS = ["stripes", "hoops", "sash", "halves", "pinstripes", "plain"] as const;

// Your team's shirt from the back, hanging on a hanger: the team name across
// the shoulders and your signup number, big. Colours and design come from the
// entry, so every team's kit is different.
export function Kit({ data, box }: { data: KitData; box: Box }) {
  const rand = seededRandom(`kit:${data.seed}`);
  const design = DESIGNS[Math.floor(rand() * DESIGNS.length)];
  let second = SECONDS[Math.floor(rand() * SECONDS.length)];
  if (second.toLowerCase() === data.color.toLowerCase()) second = "#0B0B0B";
  const kind = shirtFor(data.sport);

  // Fit the 400 x 440 shirt (plus 70 for the hanger) inside the box.
  const s = Math.min(box.width / 400, box.height / 510);
  const x0 = box.x + (box.width - 400 * s) / 2;
  const y0 = box.y + 70 * s;
  const X = (u: number) => x0 + u * s;
  const Y = (v: number) => y0 + v * s;
  const shirt = scalePath(SHIRTS[kind], X, Y);
  const clipId = `kit-${data.seed.replace(/[^a-zA-Z0-9]/g, "").slice(0, 10)}`;

  // Name across the shoulders: as big as fits the back.
  const name = data.name.toUpperCase().slice(0, 16);
  const nameSize = Math.min(46, 250 / Math.max(4, name.length) * 1.6) * s;
  // Text colour that reads on the main colour; dark outline so it reads on any pattern.
  const ink = "#FFFFFF";

  return (
    <G>
      <Defs>
        <ClipPath id={clipId}>
          <Path d={shirt} />
        </ClipPath>
      </Defs>

      {/* The hanger */}
      <Path
        d={`M ${X(200)} ${Y(-58)} q ${18 * s} ${-2 * s} ${18 * s} ${14 * s} q 0 ${12 * s} ${-18 * s} ${20 * s} L ${X(200)} ${Y(-14)}`}
        stroke="#D9D9D9"
        strokeWidth={7 * s}
        fill="none"
        strokeLinecap="round"
      />
      <Path d={`M ${X(70)} ${Y(30)} L ${X(200)} ${Y(-16)} L ${X(330)} ${Y(30)}`} stroke="#D9D9D9" strokeWidth={9 * s} fill="none" strokeLinecap="round" />

      {/* Soft shadow behind the shirt */}
      <Path d={scalePath(SHIRTS[kind], (u) => X(u) + 10 * s, (v) => Y(v) + 14 * s)} fill="#000000" fillOpacity={0.35} />

      {/* Fabric: main colour + the design, clipped to the shirt */}
      <G clipPath={`url(#${clipId})`}>
        <Rect x={X(0)} y={Y(0)} width={400 * s} height={440 * s} fill={data.color} />
        {design === "stripes"
          ? [0, 1, 2, 3, 4].map((i) => <Rect key={i} x={X(30 + i * 76)} y={Y(0)} width={38 * s} height={440 * s} fill={second} />)
          : design === "pinstripes"
            ? Array.from({ length: 13 }, (_, i) => <Rect key={i} x={X(14 + i * 30)} y={Y(0)} width={5 * s} height={440 * s} fill={second} fillOpacity={0.8} />)
            : design === "hoops"
              ? [0, 1, 2, 3].map((i) => <Rect key={i} x={X(0)} y={Y(70 + i * 96)} width={400 * s} height={44 * s} fill={second} />)
              : design === "sash"
                ? <Polygon points={pts([[290, 0], [400, 0], [400, 60], [110, 440], [0, 440], [0, 380]], X, Y)} fill={second} />
                : design === "halves"
                  ? <Rect x={X(200)} y={Y(0)} width={200 * s} height={440 * s} fill={second} />
                  : null}
        {/* Trim: neck, sleeve cuffs and hem in the second colour. */}
        <Rect x={X(0)} y={Y(420)} width={400 * s} height={20 * s} fill={second} />
        {kind !== "vest" ? (
          <>
            <Polygon points={pts([[0, 172], [22, 64], [40, 70], [18, 176]], X, Y)} fill={second} />
            <Polygon points={pts([[400, 172], [378, 64], [360, 70], [382, 176]], X, Y)} fill={second} />
          </>
        ) : null}
      </G>

      {/* Neck / collar */}
      {kind === "collar" ? (
        <Polygon points={pts([[132, 14], [200, 46], [268, 14], [250, 0], [200, 22], [150, 0]], X, Y)} fill={second} stroke="#0B0B0B" strokeWidth={3 * s} />
      ) : (
        <Path d={`M ${X(kind === "vest" ? 140 : 132)} ${Y(kind === "vest" ? 10 : 18)} C ${X(165)} ${Y(48)} ${X(235)} ${Y(48)} ${X(kind === "vest" ? 260 : 268)} ${Y(kind === "vest" ? 10 : 18)}`} stroke={second} strokeWidth={10 * s} fill="none" />
      )}

      {/* Outline */}
      <Path d={shirt} fill="none" stroke="#0B0B0B" strokeWidth={4 * s} strokeOpacity={0.6} />

      {/* Name across the shoulders, number below: outlined so they read on any design. */}
      <OutlinedText x={X(200)} y={Y(132)} size={nameSize} outline={5 * s} spacing={4 * s} fill={ink}>
        {name}
      </OutlinedText>
      <OutlinedText x={X(200)} y={Y(352)} size={190 * s} outline={10 * s} fill={ink}>
        {String(data.number)}
      </OutlinedText>
    </G>
  );
}

// Shirt lettering: a thick dark outline drawn first, the white letters on top
// (works the same on phones and web).
function OutlinedText(props: { x: number; y: number; size: number; outline: number; fill: string; spacing?: number; children: string }) {
  const { x, y, size, outline, fill, spacing = 0, children } = props;
  return (
    <G>
      <SvgText fontFamily={STICKER_FONT} x={x} y={y} fontSize={size} fontWeight="900" textAnchor="middle" letterSpacing={spacing} fill="#0B0B0B" stroke="#0B0B0B" strokeWidth={outline} strokeLinejoin="round">
        {children}
      </SvgText>
      <SvgText fontFamily={STICKER_FONT} x={x} y={y} fontSize={size} fontWeight="900" textAnchor="middle" letterSpacing={spacing} fill={fill}>
        {children}
      </SvgText>
    </G>
  );
}

// Path in the 400 x 440 box -> real pixels. Only M, L, C commands (x y pairs).
function scalePath(d: string, X: (u: number) => number, Y: (v: number) => number): string {
  const tokens = d.match(/[A-Za-z]|-?\d+(?:\.\d+)?/g) ?? [];
  const out: string[] = [];
  let i = 0;
  for (const tok of tokens) {
    if (/[A-Za-z]/.test(tok)) {
      out.push(tok);
      i = 0;
      continue;
    }
    const n = Number(tok);
    out.push(String(Math.round((i % 2 === 0 ? X(n) : Y(n)) * 10) / 10));
    i += 1;
  }
  return out.join(" ");
}

function pts(list: [number, number][], X: (u: number) => number, Y: (v: number) => number): string {
  return list.map(([u, v]) => `${X(u)},${Y(v)}`).join(" ");
}
