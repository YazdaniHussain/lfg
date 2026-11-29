// The AI document check (Step 18), app side.
//
// The app never talks to the AI. It asks OUR Edge Function "verify-licence"
// to check a turf; the function reads the licence from the private bucket
// on the server, gets the fields read by the AI, compares them with the
// database and saves only the verdict. The app just shows the result.

import { FunctionsHttpError } from "@supabase/supabase-js";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

import { supabase } from "@/lib/supabase";

export type DocCheckStatus = "verified" | "mismatch" | "unreadable";

// What a check run tells the app straight away.
export type DocCheckResult =
  | { status: DocCheckStatus; notes: string }
  | { status: "pending" } // the AI service was down or busy: try again later
  | { status: "needs_photo" }; // the licence is a PDF

export const PDF_HINT = "Upload a clear photo of your licence to get the Documents checked badge.";
export const PENDING_HINT = "Check pending, try again later.";

// Only photos can be read by the check (PDFs are stored, but not checked).
export function isPhotoLicence(path: string | null): boolean {
  return !!path && /\.(jpe?g|png)$/i.test(path);
}

const MAX_WIDTH = 1600;

// Before upload: shrink a licence photo to at most 1600 px wide and save it
// as a JPEG at 80% quality. Still sharp enough to read, but small (a few
// hundred KB), so the upload and the check are fast.
export async function prepareLicencePhoto(uri: string): Promise<{ uri: string; mimeType: string; name: string }> {
  const original = await ImageManipulator.manipulate(uri).renderAsync();
  const context = ImageManipulator.manipulate(uri);
  if (original.width > MAX_WIDTH) context.resize({ width: MAX_WIDTH }); // height follows the aspect ratio
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  return { uri: saved.uri, mimeType: "image/jpeg", name: "licence.jpg" };
}

// Run the check for one of your turfs. Never throws for "AI unavailable"
// (that's { status: "pending" }); throws with a clear message for things
// like the daily limit or not being the owner.
export async function runDocCheck(turfId: string): Promise<DocCheckResult> {
  const { data, error } = await supabase.functions.invoke("verify-licence", { body: { turfId } });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const body = await error.context.json().catch(() => null);
      throw new Error(body?.error ?? "Couldn't run the check.");
    }
    return { status: "pending" }; // network problem reaching the function
  }
  return data as DocCheckResult;
}

// Short labels for the owner's screens.
export function docCheckMessage(status: DocCheckStatus | null, notes: string | null, path: string | null): string {
  if (!path) return "Upload your licence to get the Documents checked badge.";
  if (!isPhotoLicence(path)) return PDF_HINT;
  if (status === "verified") return "Your licence matches your details. Players see the Documents checked badge.";
  if (status === "mismatch") return notes ? `What to fix: ${notes}` : "Your licence doesn't match your details.";
  if (status === "unreadable") return notes ?? "Couldn't read the document clearly, please upload a sharper photo.";
  return "Not checked yet.";
}
