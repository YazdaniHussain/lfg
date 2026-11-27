// Generative art for story stickers.
//
// A "seed" (e.g. the booking code) is turned into a number that starts a small
// pseudo-random number generator. Every choice below (style, colours, every
// line, ring and dot) comes from that generator, so:
//   - the same seed always draws the same picture (re-sharing looks the same)
//   - a different seed draws a different picture (no two games look alike)

export const STICKER_W = 1080;
export const STICKER_H = 1920;

// ---------- seeded randomness ----------

// Text -> 32-bit number (FNV-1a hash).
function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Mulberry32: a tiny generator; returns numbers in [0, 1) in a fixed order.
function makeRandom(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- what the art is made of ----------

export type ArtShape =
  | { kind: "path"; d: string; stroke: string; width: number; opacity: number; dash?: string }
  | { kind: "circle"; cx: number; cy: number; r: number; fill?: string; stroke?: string; width?: number; opacity: number; dash?: string }
  | { kind: "polygon"; points: string; fill: string; opacity: number };

export type StickerArt = {
  style: "waves" | "orbits" | "shards" | "constellation";
  background: [string, string]; // top -> bottom gradient
  accent: string; // always the LFG lime
  second: string; // a second colour picked per sticker
  glow: { cx: number; cy: number; r: number };
  shapes: ArtShape[];
};

const LIME = "#C6FF00";
const SECOND_COLOURS = ["#00E5FF", "#FF3D9A", "#FF8A00", "#8B5CF6", "#00FFA3", "#FFD600", "#4D7CFF"];
const BACKGROUNDS: [string, string][] = [
  ["#0B0B0B", "#121A05"],
  ["#07090F", "#0B0B0B"],
  ["#120712", "#0B0B0B"],
  ["#0B0B0B", "#03140F"],
  ["#0F0A04", "#0B0B0B"],
];

const round = (n: number) => Math.round(n * 10) / 10;

export function generateArt(seedText: string): StickerArt {
  const rand = makeRandom(hashSeed(seedText));
  const pick = <T>(list: T[]) => list[Math.floor(rand() * list.length)];
  const between = (min: number, max: number) => min + rand() * (max - min);

  const style = pick(["waves", "orbits", "shards", "constellation"] as const);
  const second = pick(SECOND_COLOURS);
  const colour = () => (rand() < 0.6 ? LIME : second);
  const shapes: ArtShape[] = [];

  // The art lives mostly in the top ~60%, leaving room for the text below.
  const artBottom = STICKER_H * 0.62;

  if (style === "waves") {
    // Flowing lines across the card, each a smooth curve with its own rhythm.
    const lines = Math.floor(between(16, 30));
    const amplitude = between(40, 160);
    const frequency = between(1.2, 3.2);
    const tilt = between(-0.25, 0.25);
    for (let i = 0; i < lines; i++) {
      const baseY = between(120, artBottom);
      const phase = rand() * Math.PI * 2;
      let d = "";
      for (let x = -60; x <= STICKER_W + 60; x += 60) {
        const y = baseY + Math.sin((x / STICKER_W) * Math.PI * frequency + phase) * amplitude + (x - STICKER_W / 2) * tilt;
        d += `${x === -60 ? "M" : "L"}${round(x)},${round(y)} `;
      }
      shapes.push({ kind: "path", d, stroke: colour(), width: between(2, 9), opacity: between(0.15, 0.75) });
    }
  } else if (style === "orbits") {
    // Rings around a random centre, some dashed, with small "planets" on them.
    const cx = between(240, 840);
    const cy = between(380, 900);
    const rings = Math.floor(between(9, 18));
    for (let i = 0; i < rings; i++) {
      const r = 60 + i * between(28, 52);
      shapes.push({
        kind: "circle", cx, cy, r, stroke: colour(), width: between(2, 8), opacity: between(0.2, 0.8),
        dash: rand() < 0.5 ? `${Math.floor(between(6, 60))} ${Math.floor(between(8, 40))}` : undefined,
      });
      if (rand() < 0.6) {
        const angle = rand() * Math.PI * 2;
        shapes.push({ kind: "circle", cx: round(cx + Math.cos(angle) * r), cy: round(cy + Math.sin(angle) * r), r: between(8, 26), fill: colour(), opacity: 0.95 });
      }
    }
  } else if (style === "shards") {
    // Sharp triangles scattered like broken glass.
    const count = Math.floor(between(22, 42));
    for (let i = 0; i < count; i++) {
      const x = between(-80, STICKER_W + 80);
      const y = between(-40, artBottom);
      const size = between(60, 320);
      const p = [0, 1, 2]
        .map(() => `${round(x + between(-size, size))},${round(y + between(-size, size))}`)
        .join(" ");
      shapes.push({ kind: "polygon", points: p, fill: colour(), opacity: between(0.06, 0.45) });
    }
  } else {
    // Dots joined to their nearest neighbours, like a star map.
    const count = Math.floor(between(40, 70));
    const dots = Array.from({ length: count }, () => ({ x: between(40, STICKER_W - 40), y: between(80, artBottom) }));
    for (const a of dots) {
      const nearest = dots
        .filter((b) => b !== a)
        .sort((b, c) => Math.hypot(b.x - a.x, b.y - a.y) - Math.hypot(c.x - a.x, c.y - a.y))
        .slice(0, 2);
      for (const b of nearest) {
        shapes.push({ kind: "path", d: `M${round(a.x)},${round(a.y)} L${round(b.x)},${round(b.y)}`, stroke: colour(), width: between(1.5, 4), opacity: between(0.15, 0.5) });
      }
    }
    for (const a of dots) {
      shapes.push({ kind: "circle", cx: round(a.x), cy: round(a.y), r: between(4, 16), fill: colour(), opacity: between(0.5, 1) });
    }
  }

  return {
    style,
    background: pick(BACKGROUNDS),
    accent: LIME,
    second,
    glow: { cx: between(150, 930), cy: between(200, 800), r: between(380, 650) },
    shapes,
  };
}

// ---------- overlay stickers (sky + pitch / trail + graph) ----------

// Transparent, portrait 4:5, to sit on top of your own photo or video.
export const OVERLAY_W = 1080;
export const OVERLAY_H = 1350;

// Seeded randomness for the overlays (stars in the sky, natural-looking player
// positions on the pitch). Same text in, same numbers out.
export function seededRandom(seedText: string): () => number {
  return makeRandom(hashSeed(seedText));
}
