import { Circle, G, Path } from "react-native-svg";

import { ShadowText } from "@/components/stickers/shadow-text";

export type TrailStop = { name: string; lat: number; lng: number; games: number };

type Props = {
  stops: TrailStop[]; // turfs in the order you FIRST played there
  box: { x: number; y: number; width: number; height: number };
};

const LIME = "#C6FF00";

// Your route through the city: every turf you've played at, at its real map
// position, joined in the order you discovered them. Bigger dot = more games.
export function TurfTrail({ stops, box }: Props) {
  if (stops.length === 0) {
    return (
      <ShadowText x={box.x + box.width / 2} y={box.y + box.height / 2} size={44} weight="800" fill="#FFFFFF" anchor="middle">
        Your trail starts with your first game
      </ShadowText>
    );
  }

  // Real positions -> box. Longitude degrees are narrower than latitude ones
  // away from the equator, so x is scaled by cos(latitude) to keep the map true.
  const midLat = stops.reduce((s, p) => s + p.lat, 0) / stops.length;
  const kx = Math.cos((midLat * Math.PI) / 180);
  const xs = stops.map((p) => p.lng * kx);
  const ys = stops.map((p) => -p.lat); // north is up
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const spanX = Math.max(...xs) - minX || 1e-6;
  const spanY = Math.max(...ys) - minY || 1e-6;
  const pad = 70;
  const scale = Math.min((box.width - pad * 2) / spanX, (box.height - pad * 2) / spanY);
  const points = stops.map((_, i) => ({
    x: box.x + pad + (xs[i] - minX) * scale + ((box.width - pad * 2) - spanX * scale) / 2,
    y: box.y + pad + (ys[i] - minY) * scale + ((box.height - pad * 2) - spanY * scale) / 2,
  }));
  const single = stops.length === 1;
  if (single) points[0] = { x: box.x + box.width / 2, y: box.y + box.height / 2 };

  const d = points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const maxGames = Math.max(...stops.map((s) => s.games));

  return (
    <G>
      {!single ? (
        <>
          <Path d={d} stroke="#000000" strokeOpacity={0.35} strokeWidth={26} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <Path d={d} stroke={LIME} strokeWidth={10} fill="none" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1 22" />
          <Path d={d} stroke={LIME} strokeOpacity={0.55} strokeWidth={4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : (
        [70, 120, 170].map((r) => <Circle key={r} cx={points[0].x} cy={points[0].y} r={r} fill="none" stroke={LIME} strokeOpacity={0.35} strokeWidth={3} />)
      )}

      {points.map((p, i) => {
        const r = 16 + 18 * (stops[i].games / maxGames);
        const latest = i === points.length - 1;
        return (
          <G key={i}>
            <Circle cx={p.x} cy={p.y} r={r + 10} fill={LIME} fillOpacity={latest ? 0.3 : 0.12} />
            <Circle cx={p.x} cy={p.y} r={r} fill={latest ? LIME : "#0B0B0B"} stroke={LIME} strokeWidth={6} />
            <ShadowText x={p.x} y={p.y - r - 18} size={30} weight="800" fill="#FFFFFF" anchor="middle">
              {`${stops[i].name.split(" ")[0]} ×${stops[i].games}`}
            </ShadowText>
          </G>
        );
      })}
    </G>
  );
}
