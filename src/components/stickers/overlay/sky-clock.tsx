import { Circle, ClipPath, Defs, G, Line, LinearGradient, Path, RadialGradient, Stop } from "react-native-svg";

import { ShadowText } from "@/components/stickers/shadow-text";
import { seededRandom } from "@/lib/sticker-art";
import { PERIOD_LABEL, SKY_COLOURS, type Sky } from "@/lib/sky";

type Props = {
  sky: Sky;
  timeLabel: string; // "7:00 PM"
  seed: string; // where the stars go
  cx: number; // centre of the horizon line
  horizonY: number;
  radius: number;
};

// A half-dome of sky at the exact hour of the game: the right colours for the
// time of day, the sun (or the moon in its real phase) at its real position on
// the arc from sunrise to sunset, and stars after dark.
export function SkyClock({ sky, timeLabel, seed, cx, horizonY, radius }: Props) {
  const [top, horizon] = SKY_COLOURS[sky.period];
  const t = sky.sunT ?? sky.moonT ?? 0.5;
  // Position on the arc: t = 0 on the left horizon, 1 on the right.
  const angle = Math.PI * (1 - t);
  const bodyX = cx + Math.cos(angle) * radius * 0.78;
  const bodyY = horizonY - Math.sin(angle) * radius * 0.78;
  const isSun = sky.sunT !== null;
  const dome = `M${cx - radius},${horizonY} A${radius},${radius} 0 0 1 ${cx + radius},${horizonY} Z`;

  // Stars only at night (and a few at dawn/dusk), placed from the seed.
  const rand = seededRandom(`stars:${seed}`);
  const starCount = sky.period === "night" ? 38 : sky.period === "day" ? 0 : 10;
  const stars = Array.from({ length: starCount }, () => {
    const a = Math.PI * (0.05 + rand() * 0.9);
    const d = radius * (0.15 + rand() * 0.8);
    return { x: cx + Math.cos(a) * d, y: horizonY - Math.sin(a) * d, r: 1.5 + rand() * 3.5, o: 0.4 + rand() * 0.6 };
  });

  // Moon shape: a lit disc with a dark disc slid across it. Waxing (phase < 0.5)
  // is lit on the right; waning on the left. Clipped to the moon's circle.
  const moonR = 46;
  const shadowShift = moonR * 2 * sky.moonLit * (sky.moonPhase < 0.5 ? -1 : 1);

  return (
    <G>
      <Defs>
        <LinearGradient id="skyFill" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={top} stopOpacity="0.92" />
          <Stop offset="1" stopColor={horizon} stopOpacity="0.92" />
        </LinearGradient>
        <RadialGradient id="sunGlow" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={isSun ? "#FFE680" : "#DDE6FF"} stopOpacity="0.8" />
          <Stop offset="1" stopColor={isSun ? "#FFE680" : "#DDE6FF"} stopOpacity="0" />
        </RadialGradient>
        <ClipPath id="moonClip">
          <Circle cx={bodyX} cy={bodyY} r={moonR} />
        </ClipPath>
      </Defs>

      <Path d={dome} fill="url(#skyFill)" />
      {stars.map((s, i) => (
        <Circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#FFFFFF" fillOpacity={s.o} />
      ))}

      {/* The path the sun/moon travels, and the horizon. */}
      <Path
        d={`M${cx - radius * 0.78},${horizonY} A${radius * 0.78},${radius * 0.78} 0 0 1 ${cx + radius * 0.78},${horizonY}`}
        stroke="#FFFFFF"
        strokeOpacity={0.35}
        strokeWidth={3}
        strokeDasharray="10 14"
        fill="none"
      />
      <Line x1={cx - radius - 30} y1={horizonY} x2={cx + radius + 30} y2={horizonY} stroke="#C6FF00" strokeWidth={6} strokeLinecap="round" />

      <Circle cx={bodyX} cy={bodyY} r={moonR * 2.4} fill="url(#sunGlow)" />
      {isSun ? (
        <Circle cx={bodyX} cy={bodyY} r={moonR} fill="#FFD84D" stroke="#FFF3B0" strokeWidth={6} />
      ) : (
        <G clipPath="url(#moonClip)">
          <Circle cx={bodyX} cy={bodyY} r={moonR} fill="#EEF2FF" />
          <Circle cx={bodyX + shadowShift} cy={bodyY} r={moonR} fill="#0B1030" fillOpacity={0.92} />
        </G>
      )}

      <ShadowText x={cx} y={horizonY - radius - 24} size={34} weight="800" fill="#FFFFFF" spacing={4} anchor="middle">
        {`${PERIOD_LABEL[sky.period].toUpperCase()} · ${timeLabel}`}
      </ShadowText>
    </G>
  );
}
