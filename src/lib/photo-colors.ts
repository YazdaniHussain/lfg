// A photo's colours: the photo is shrunk to a tiny 12 x 20 picture and its
// pixels are read (jpeg-js, plain JavaScript, so it works on phones and the
// web). Gives the colour of the top and the bottom (for a matching
// gradient background, like Instagram) and its main colours.

import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { decode } from "jpeg-js";

export type PhotoColors = { top: string; bottom: string; palette: string[] };

const hex = (r: number, g: number, b: number) =>
  "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("").toUpperCase();

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function photoColors(uri: string): Promise<PhotoColors> {
  const small = await ImageManipulator.manipulate(uri).resize({ width: 12, height: 20 }).renderAsync();
  const saved = await small.saveAsync({ format: SaveFormat.JPEG, compress: 0.9, base64: true });
  const { data, width, height } = decode(base64ToBytes(saved.base64 ?? ""), { useTArray: true });

  // average colour of some rows
  const average = (fromRow: number, toRow: number) => {
    let r = 0;
    let g = 0;
    let b = 0;
    let n = 0;
    for (let y = fromRow; y < toRow; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        r += data[i];
        g += data[i + 1];
        b += data[i + 2];
        n++;
      }
    }
    return n ? hex(r / n, g / n, b / n) : "#0B0B0B";
  };
  const third = Math.max(1, Math.floor(height / 3));

  // main colours: group similar pixels (4 levels per channel), most common first
  const groups = new Map<string, { r: number; g: number; b: number; n: number }>();
  for (let i = 0; i < width * height * 4; i += 4) {
    const key = `${data[i] >> 6}${data[i + 1] >> 6}${data[i + 2] >> 6}`;
    const grp = groups.get(key) ?? { r: 0, g: 0, b: 0, n: 0 };
    grp.r += data[i];
    grp.g += data[i + 1];
    grp.b += data[i + 2];
    grp.n++;
    groups.set(key, grp);
  }
  const palette = [...groups.values()]
    .sort((a, b) => b.n - a.n)
    .slice(0, 8)
    .map((g) => hex(g.r / g.n, g.g / g.n, g.b / g.n));

  return { top: average(0, third), bottom: average(height - third, height), palette };
}
