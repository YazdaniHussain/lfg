import Svg from "react-native-svg";

import { Pitch } from "@/components/stickers/overlay/pitch";
import { PlayGraph, type PlayDay } from "@/components/stickers/overlay/play-graph";
import { SkyClock } from "@/components/stickers/overlay/sky-clock";
import { TurfTrail, type TrailStop } from "@/components/stickers/overlay/turf-trail";
import { ShadowText } from "@/components/stickers/shadow-text";
import type { StickerContent } from "@/components/stickers/sticker-svg";
import {
  TournamentArt,
  type TournamentDesign,
  type TournamentStickerData,
} from "@/components/stickers/tournament/tournament-art";
import { OVERLAY_H, OVERLAY_W } from "@/lib/sticker-art";
import type { Sky } from "@/lib/sky";
import type { Sport } from "@/lib/turfs";

// Everything the overlay draws comes from the real game / your real history.
export type OverlayData =
  | {
      type: "game";
      seed: string;
      sky: Sky;
      timeLabel: string; // "7:00 PM"
      sport: Sport;
      lengthM: number;
      widthM: number;
      players: number;
      capacity: number;
      facts: string; // "Sat 28 Nov · 60 x 40 m · 19/22 players"
    }
  | {
      type: "tournament";
      tournament: TournamentStickerData;
      facts: string; // "Sat 6 Dec · Night Shift Turf · 8 teams"
    }
  | {
      type: "stats";
      trail: TrailStop[];
      weeks: PlayDay[][];
      streak: number;
      facts: string; // "5 turfs · 23 games · 4-week streak"
    };

type Props = {
  overlay: OverlayData;
  content: StickerContent; // kicker + title
  width: number; // on-screen width; the drawing is always 1080 x 1350
  design?: TournamentDesign; // tournament stickers: which design (kit / bracket / lineup)
};

const LIME = "#C6FF00";

// The transparent sticker you place on your own photo or video.
//   Game:  the sky at the hour you played, above the real turf with every player.
//   Stats: your trail across the city's turfs, above your 12-week play graph.
export function StickerOverlaySvg({ overlay, content, width, design = "kit" }: Props) {
  const height = (width * OVERLAY_H) / OVERLAY_W;

  return (
    <Svg width={width} height={height} viewBox={`0 0 ${OVERLAY_W} ${OVERLAY_H}`}>
      {overlay.type === "game" ? (
        <>
          <SkyClock sky={overlay.sky} timeLabel={overlay.timeLabel} seed={overlay.seed} cx={540} horizonY={470} radius={360} />
          <Pitch
            sport={overlay.sport}
            lengthM={overlay.lengthM}
            widthM={overlay.widthM}
            players={overlay.players}
            capacity={overlay.capacity}
            seed={overlay.seed}
            box={{ x: 110, y: 520, width: 860, height: 390 }}
          />
          <ShadowText x={110} y={1010} size={40} weight="900" fill={LIME} spacing={6}>
            {`LFG · ${content.kicker}`}
          </ShadowText>
          <ShadowText x={110} y={1090} size={70} weight="900" fill="#FFFFFF">
            {content.title.length > 22 ? `${content.title.slice(0, 21)}…` : content.title}
          </ShadowText>
          <ShadowText x={110} y={1160} size={38} weight="700" fill="#FFFFFF">
            {overlay.facts}
          </ShadowText>
        </>
      ) : overlay.type === "tournament" ? (
        // Your kit, the bracket or your lineup, big, with the tournament under it.
        <>
          <TournamentArt design={design} data={overlay.tournament} box={{ x: 70, y: 110, width: 940, height: 760 }} />
          <ShadowText x={540} y={1010} size={40} weight="900" fill={LIME} spacing={6} anchor="middle">
            {`LFG · ${content.kicker}`}
          </ShadowText>
          <ShadowText x={540} y={1090} size={64} weight="900" fill="#FFFFFF" anchor="middle">
            {content.title.length > 24 ? `${content.title.slice(0, 23)}…` : content.title}
          </ShadowText>
          <ShadowText x={540} y={1160} size={36} weight="700" fill="#FFFFFF" anchor="middle">
            {overlay.facts}
          </ShadowText>
        </>
      ) : (
        <>
          <ShadowText x={110} y={120} size={40} weight="900" fill={LIME} spacing={6}>
            {`LFG · ${content.kicker}`}
          </ShadowText>
          <ShadowText x={110} y={200} size={70} weight="900" fill="#FFFFFF">
            {content.title}
          </ShadowText>
          <TurfTrail stops={overlay.trail} box={{ x: 60, y: 230, width: 960, height: 500 }} />
          <PlayGraph weeks={overlay.weeks} streakWeeks={overlay.streak} x={136} y={790} />
          <ShadowText x={540} y={1300} size={40} weight="800" fill="#FFFFFF" anchor="middle">
            {overlay.facts}
          </ShadowText>
        </>
      )}
    </Svg>
  );
}
