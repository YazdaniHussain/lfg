// Game, tournament and stats stickers in a Gen Z style (Chrome, Acid, Sticker,
// Aura, Swiss, Sort, 8-Bit). Same real data as before (your kit / the real
// bracket / your lineup; your turf trail + play graph), dressed in the style.
//   StyledStorySvg   - full story, 1080 x 1920
//   StyledOverlaySvg - see-through sticker for your own photo, 1080 x 1350

import Svg, { G } from "react-native-svg";

import { Pitch } from "@/components/stickers/overlay/pitch";
import { PlayGraph } from "@/components/stickers/overlay/play-graph";
import { SkyClock } from "@/components/stickers/overlay/sky-clock";
import { TurfTrail } from "@/components/stickers/overlay/turf-trail";
import type { OverlayData } from "@/components/stickers/sticker-overlay-svg";
import type { StickerContent } from "@/components/stickers/sticker-svg";
import { Backdrop, Decor, Label, Panel, Pill, StyleDefs, Title, type Box } from "@/components/stickers/styled/style-parts";
import { TournamentArt, type TournamentDesign } from "@/components/stickers/tournament/tournament-art";
import { OVERLAY_H, OVERLAY_W, STICKER_H, STICKER_W } from "@/lib/sticker-art";
import { LIME, styleById, type StickerStyleId } from "@/lib/sticker-styles";

type Props = {
  style: StickerStyleId;
  seed: string;
  content: StickerContent;
  overlay: OverlayData; // game, tournament or stats
  design: TournamentDesign; // tournament: kit / bracket / lineup
  width: number; // on-screen width
};

const CAPTIONS: Record<TournamentDesign, string> = { kit: "THE KIT", bracket: "THE DRAW", lineup: "THE LINEUP" };

// The real-data art inside the panel.
function Art({ overlay, design, box, graphScale }: { overlay: OverlayData; design: TournamentDesign; box: Box; graphScale: number }) {
  if (overlay.type === "tournament") return <TournamentArt design={design} data={overlay.tournament} box={box} />;
  if (overlay.type === "game") {
    // A game: the real sky at the hour you play, above the real turf with every player.
    const radius = box.width * 0.3;
    const horizonY = box.y + radius + 60;
    return (
      <G>
        <SkyClock sky={overlay.sky} timeLabel={overlay.timeLabel} seed={overlay.seed} cx={box.x + box.width / 2} horizonY={horizonY} radius={radius} />
        <Pitch
          sport={overlay.sport}
          lengthM={overlay.lengthM}
          widthM={overlay.widthM}
          players={overlay.players}
          capacity={overlay.capacity}
          seed={overlay.seed}
          box={{ x: box.x + 30, y: horizonY + 30, width: box.width - 60, height: box.y + box.height - horizonY - 40 }}
        />
      </G>
    );
  }
  // Stats: your trail across the city on top, your last 12 weeks below.
  const trailH = box.height * 0.44;
  const graphW = 818 * graphScale; // PlayGraph's natural size: 818 x 448
  return (
    <G>
      <TurfTrail stops={overlay.trail} box={{ x: box.x, y: box.y, width: box.width, height: trailH }} />
      <G transform={`translate(${box.x + (box.width - graphW) / 2} ${box.y + trailH + 24}) scale(${graphScale})`}>
        <PlayGraph weeks={overlay.weeks} streakWeeks={overlay.streak} x={0} y={0} />
      </G>
    </G>
  );
}

// Splits a title into at most 2 lines of about `max` letters (whole words).
function twoLines(text: string, max: number): string[] {
  const words = text.split(/\s+/);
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
  if (lines.length > 2) return [lines[0], `${lines[1].slice(0, max - 1)}…`];
  return lines;
}

export function StyledStorySvg({ style, seed, content, overlay, design, width }: Props) {
  const s = styleById(style);
  const titleLines = twoLines(content.title, 13);
  const titleSize = titleLines.length > 1 ? 100 : 124;
  const titleTop = content.stats?.length ? 1150 : 1330; // no numbers row: the text sits lower
  const lineGap = style === "brutal" ? 1.24 : 1.08; // brutal's text blocks need room between lines
  const linesTop = titleTop + titleSize * 0.95 + (titleLines.length - 1) * titleSize * lineGap + (style === "brutal" ? 96 : 70);
  const labelDrop = style === "brutal" ? 76 : 58; // under the number's block + shadow
  const statsTop = linesTop + (content.lines.length - 1) * 56 + 150;
  const caption =
    overlay.type === "tournament" ? CAPTIONS[design] : overlay.type === "game" ? "THE HOUR · THE TURF" : "TURF TRAIL · PLAY GRAPH";

  return (
    <Svg width={width} height={(width * STICKER_H) / STICKER_W} viewBox={`0 0 ${STICKER_W} ${STICKER_H}`}>
      <StyleDefs />
      <Backdrop style={style} seed={seed} width={STICKER_W} height={STICKER_H} />

      <Title style={style} x={80} y={150} size={92} text="LFG" />
      <Pill style={style} x={80} y={235} text={content.kicker} />

      <Panel style={style} box={{ x: 90, y: 330, width: 900, height: 730 }} caption={caption}>
        <Art
          overlay={overlay}
          design={design}
          box={overlay.type === "tournament" ? { x: 130, y: 360, width: 820, height: 620 } : { x: 120, y: 350, width: 840, height: 690 }}
          graphScale={0.8}
        />
      </Panel>

      {titleLines.map((line, i) => (
        <Title key={i} style={style} x={80} y={titleTop + titleSize * 0.95 + i * titleSize * lineGap} size={titleSize} text={line} />
      ))}
      {content.lines.map((line, i) => (
        <Label key={i} style={style} x={80} y={linesTop + i * 56} size={42} text={line} color={i === 0 ? s.body : s.dim} weight={i === 0 ? "800" : "700"} />
      ))}

      {content.stats?.slice(0, 3).map((stat, i) => (
        <G key={i}>
          <Title style={style} x={80 + i * 320} y={statsTop} size={92} text={stat.value} />
          <Label style={style} x={84 + i * 320} y={statsTop + labelDrop} size={30} text={stat.label.toUpperCase()} color={s.light ? "#0B0B0B" : LIME} weight="800" spacing={3} />
        </G>
      ))}

      <Label style={style} x={80} y={STICKER_H - 70} size={32} text={content.footer} color={s.dim} weight="700" />
    </Svg>
  );
}

export function StyledOverlaySvg({ style, seed, content, overlay, design, width }: Props) {
  const panel = { x: 70, y: 80, width: 940, height: 820 };
  const title = content.title.length > 20 ? `${content.title.slice(0, 19)}…` : content.title;
  const facts = overlay.facts;
  const caption =
    overlay.type === "tournament" ? CAPTIONS[design] : overlay.type === "game" ? "THE HOUR · THE TURF" : undefined;
  return (
    <Svg width={width} height={(width * OVERLAY_H) / OVERLAY_W} viewBox={`0 0 ${OVERLAY_W} ${OVERLAY_H}`}>
      <StyleDefs />
      <Decor style={style} seed={seed} around={panel} />
      <Panel style={style} box={panel} caption={caption}>
        <Art
          overlay={overlay}
          design={design}
          box={overlay.type === "tournament" ? { x: 110, y: 120, width: 860, height: 700 } : { x: 100, y: 110, width: 880, height: 780 }}
          graphScale={0.85}
        />
      </Panel>
      <Pill style={style} x={540} y={985} text={`LFG · ${content.kicker}`} anchor="middle" />
      <Title style={style} x={540} y={1110} size={76} text={title} anchor="middle" onPhoto />
      <Label style={style} x={540} y={1190} size={34} text={facts} color="#FFFFFF" weight="800" anchor="middle" onPhoto />
    </Svg>
  );
}
