import type { RefObject } from "react";
import type { HostInstance } from "react-native";

export type StickerSize = { width: number; height: number }; // output pixels

// Browser version: the sticker is an <svg> on the page. We copy that SVG,
// draw it onto a full-size canvas and turn it into a PNG.
// (react-native-view-shot only works on phones.)
async function renderPng(target: RefObject<HostInstance | null>, size: StickerSize): Promise<Blob> {
  const box = target.current as unknown as HTMLElement | null;
  const svg = box?.querySelector("svg");
  if (!svg) throw new Error("The sticker isn't ready yet.");

  // A full-size copy of the SVG (the one on screen is scaled down).
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute("width", String(size.width));
  copy.setAttribute("height", String(size.height));
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const svgText = new XMLSerializer().serializeToString(copy);
  const svgUrl = URL.createObjectURL(new Blob([svgText], { type: "image/svg+xml;charset=utf-8" }));

  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Couldn't draw the sticker."));
      img.src = svgUrl;
    });
    const canvas = document.createElement("canvas"); // starts transparent
    canvas.width = size.width;
    canvas.height = size.height;
    canvas.getContext("2d")!.drawImage(image, 0, 0, size.width, size.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't make the PNG."))), "image/png")
    );
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

// "Share" on web = download the PNG.
export async function shareSticker(target: RefObject<HostInstance | null>, fileName: string, size: StickerSize): Promise<void> {
  const png = await renderPng(target, size);
  const link = document.createElement("a");
  link.href = URL.createObjectURL(png);
  link.download = `${fileName}.png`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}

// Copy the PNG to the clipboard (works in modern browsers on https or localhost).
export async function copySticker(target: RefObject<HostInstance | null>, size: StickerSize): Promise<void> {
  const png = await renderPng(target, size);
  if (!navigator.clipboard || typeof ClipboardItem === "undefined") {
    throw new Error("This browser can't copy images. Use Download instead.");
  }
  await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
}

// The sticker as a PNG (a browser blob: link) for "Share to LFG story".
export async function stickerToFile(target: RefObject<HostInstance | null>, size: StickerSize): Promise<string> {
  return URL.createObjectURL(await renderPng(target, size));
}
