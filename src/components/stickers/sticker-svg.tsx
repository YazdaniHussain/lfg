import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  Polygon,
  RadialGradient,
  Rect,
  Stop,
  Text as SvgText,
} from "react-native-svg";

import type { ReactNode } from "react";

import { STICKER_H, STICKER_W, type StickerArt } from "@/lib/sticker-art";

import { STICKER_FONT } from "@/components/stickers/sticker-font";
export type StickerContent = {
  kicker: string; // small line above the title, e.g. "I'M PLAYING"
  title: string; // big text, e.g. the turf name
  lines: string[]; // details under the title
  stats?: { value: string; label: string }[]; // up to 3 big numbers
  footer: string; // e.g. "Join me on LFG · lfg-turf.expo.app"
};

type Props = {
  art: StickerArt;
  content: StickerContent;
  width: number; // on-screen width; the drawing itself is always 1080 x 1920
  children?: ReactNode; // drawn over the art, under the text (e.g. a tournament crest)
};

// Splits a long title into lines of about `max` characters (whole words).
function wrap(text: string, max: number): string[] {
  const words = text.toUpperCase().split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    if ((line + " " + word).trim().length > max && line) {
      lines.push(line);
      line = word;
    } else {
      line = (line + " " + word).trim();
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

// The whole sticker as one SVG: generated art behind, LFG-styled text on top.
// Drawn at 1080 x 1920 (an Instagram story) and scaled to `width` on screen.
export function StickerSvg({ art, content, width, children }: Props) {
  const titleLines = wrap(content.title, content.title.length > 22 ? 14 : 12);
  const titleSize = titleLines.length > 2 ? 104 : 124;
  // Normally the text starts at y 1180. A long title (2-3 lines) plus stats
  // would run into the footer, so then everything moves up just enough to end
  // above it (footer at 1830; keep the stats' labels above 1770).
  const textHeight =
    70 + titleLines.length * titleSize + 60 + content.lines.length * 58 + (content.stats?.length ? 90 + 145 : 0);
  const textTop = Math.min(1180, 1770 - textHeight);
  const titleBottom = textTop + 70 + titleLines.length * titleSize;

  return (
    <Svg width={width} height={(width * STICKER_H) / STICKER_W} viewBox={`0 0 ${STICKER_W} ${STICKER_H}`}>
      <Defs>
        <LinearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={art.background[0]} />
          <Stop offset="1" stopColor={art.background[1]} />
        </LinearGradient>
        <RadialGradient id="glow" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={art.second} stopOpacity="0.35" />
          <Stop offset="1" stopColor={art.second} stopOpacity="0" />
        </RadialGradient>
        {/* Dark fade behind the text, so it's always readable over the art. */}
        <LinearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#0B0B0B" stopOpacity="0" />
          <Stop offset="0.35" stopColor="#0B0B0B" stopOpacity="0.85" />
          <Stop offset="1" stopColor="#0B0B0B" stopOpacity="0.97" />
        </LinearGradient>
      </Defs>

      <Rect x="0" y="0" width={STICKER_W} height={STICKER_H} fill="url(#bg)" />
      <Circle cx={art.glow.cx} cy={art.glow.cy} r={art.glow.r} fill="url(#glow)" />

      {art.shapes.map((s, i) =>
        s.kind === "path" ? (
          <Path key={i} d={s.d} stroke={s.stroke} strokeWidth={s.width} strokeOpacity={s.opacity} fill="none" strokeLinecap="round" strokeDasharray={s.dash} />
        ) : s.kind === "circle" ? (
          <Circle
            key={i}
            cx={s.cx}
            cy={s.cy}
            r={s.r}
            fill={s.fill ?? "none"}
            fillOpacity={s.fill ? s.opacity : undefined}
            stroke={s.stroke}
            strokeWidth={s.width}
            strokeOpacity={s.stroke ? s.opacity : undefined}
            strokeDasharray={s.dash}
          />
        ) : (
          <Polygon key={i} points={s.points} fill={s.fill} fillOpacity={s.opacity} />
        )
      )}

      {children}

      <Rect x="0" y={STICKER_H * 0.5} width={STICKER_W} height={STICKER_H * 0.5} fill="url(#shade)" />

      {/* Brand mark */}
      <SvgText fontFamily={STICKER_FONT} x="80" y="150" fill={art.accent} fontSize="84" fontWeight="900" letterSpacing="6">
        LFG
      </SvgText>

      {/* Kicker in a lime pill */}
      <Rect x="80" y={textTop - 60} rx="34" width={Math.max(260, content.kicker.length * 30 + 80)} height="68" fill={art.accent} />
      <SvgText fontFamily={STICKER_FONT} x="120" y={textTop - 14} fill="#0B0B0B" fontSize="38" fontWeight="900" letterSpacing="4">
        {content.kicker}
      </SvgText>

      {titleLines.map((line, i) => (
        <SvgText fontFamily={STICKER_FONT} key={i} x="80" y={textTop + 70 + (i + 1) * titleSize - 12} fill="#FFFFFF" fontSize={titleSize} fontWeight="900" letterSpacing="-2">
          {line}
        </SvgText>
      ))}

      {content.lines.map((line, i) => (
        <SvgText fontFamily={STICKER_FONT} key={i} x="80" y={titleBottom + 60 + i * 58} fill={i === 0 ? art.accent : "#BDBDBD"} fontSize="44" fontWeight={i === 0 ? "800" : "500"}>
          {line}
        </SvgText>
      ))}

      {content.stats?.slice(0, 3).map((stat, i) => (
        <SvgText fontFamily={STICKER_FONT} key={`v${i}`} x={80 + i * 320} y={titleBottom + 90 + content.lines.length * 58 + 90} fill="#FFFFFF" fontSize="120" fontWeight="900">
          {stat.value}
        </SvgText>
      ))}
      {content.stats?.slice(0, 3).map((stat, i) => (
        <SvgText fontFamily={STICKER_FONT} key={`l${i}`} x={84 + i * 320} y={titleBottom + 90 + content.lines.length * 58 + 145} fill={art.accent} fontSize="34" fontWeight="800" letterSpacing="3">
          {stat.label.toUpperCase()}
        </SvgText>
      ))}

      <SvgText fontFamily={STICKER_FONT} x="80" y={STICKER_H - 90} fill="#8A8A8A" fontSize="36" fontWeight="600">
        {content.footer}
      </SvgText>
    </Svg>
  );
}
