import * as Clipboard from "expo-clipboard";
import * as Sharing from "expo-sharing";
import type { RefObject } from "react";
import type { HostInstance } from "react-native";
import { captureRef } from "react-native-view-shot";

export type StickerSize = { width: number; height: number }; // output pixels

// Phones: photograph the sticker's View as a PNG (react-native-view-shot),
// then open the share sheet (Instagram story, WhatsApp status, ...).
// PNG keeps transparency, so the overlay sticker has no background.
// The browser version is sticker-share.web.ts.
export async function shareSticker(target: RefObject<HostInstance | null>, fileName: string, size: StickerSize): Promise<void> {
  if (!target.current) throw new Error("The sticker isn't ready yet.");

  const uri = await captureRef(target, {
    format: "png",
    quality: 1,
    width: size.width, // output size in pixels, whatever size it is on screen
    height: size.height,
    result: "tmpfile", // saved to a temporary file we can share
    fileName,
  });

  if (!(await Sharing.isAvailableAsync())) {
    throw new Error("Sharing isn't available on this device.");
  }
  await Sharing.shareAsync(uri, { mimeType: "image/png", dialogTitle: "Share your LFG sticker", UTI: "public.png" });
}

// Copies the sticker image, so you can paste it onto your own photo/video in
// an Instagram story (it lands as a movable sticker).
export async function copySticker(target: RefObject<HostInstance | null>, size: StickerSize): Promise<void> {
  if (!target.current) throw new Error("The sticker isn't ready yet.");
  const base64 = await captureRef(target, {
    format: "png",
    quality: 1,
    width: size.width,
    height: size.height,
    result: "base64", // the image as text, which the clipboard accepts
  });
  await Clipboard.setImageAsync(base64);
}

// The sticker as a PNG file on the phone (for "Share to LFG story").
export async function stickerToFile(target: RefObject<HostInstance | null>, size: StickerSize): Promise<string> {
  if (!target.current) throw new Error("The sticker isn't ready yet.");
  return captureRef(target, { format: "png", quality: 1, width: size.width, height: size.height, result: "tmpfile" });
}
