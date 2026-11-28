import { Bracket, type BracketData } from "@/components/stickers/tournament/bracket";
import { Kit, type KitData } from "@/components/stickers/tournament/kit";
import { Lineup, type LineupData } from "@/components/stickers/tournament/lineup";

export type TournamentDesign = "kit" | "bracket" | "lineup";

// Everything the three tournament designs draw (all real data).
export type TournamentStickerData = {
  kit: KitData;
  bracket: BracketData;
  lineup: LineupData;
};

type Box = { x: number; y: number; width: number; height: number };

// The picked design (Kit / Bracket / Lineup) drawn inside `box`.
export function TournamentArt({ design, data, box }: { design: TournamentDesign; data: TournamentStickerData; box: Box }) {
  if (design === "bracket") return <Bracket data={data.bracket} box={box} />;
  if (design === "lineup") return <Lineup data={data.lineup} box={box} />;
  return <Kit data={data.kit} box={box} />;
}
