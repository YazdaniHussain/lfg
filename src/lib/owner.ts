import { randomUUID } from "expo-crypto";
import { Linking, Platform } from "react-native";

import { prepareLicencePhoto } from "@/lib/doc-check";
import { readFileBytes } from "@/lib/read-file";
import { sendRefundsNow } from "@/lib/payments";
import { supabase } from "@/lib/supabase";
import type { Sport } from "@/lib/turfs";

const MAX_FILE_BYTES = 5 * 1024 * 1024; // same 5 MB limit as the buckets (001_core.sql)

// ---------- My turfs ----------

export type MyTurf = {
  id: string;
  name: string;
  sports: Sport[];
  address: string;
  lat: number;
  lng: number;
  status: "active" | "hidden";
  hidden_reason: string | null;
  licence_masked: string; // e.g. "••••1234": the full number never leaves the database
  licence_path: string | null; // null after "Delete my documents"
  doc_check_status: "verified" | "mismatch" | "unreadable" | null; // null = not checked yet
  doc_check_notes: string | null; // what to fix (owner only)
  doc_checked_at: string | null;
  photo_paths: string[];
  created_at: string;
};

// Your own turfs, with owner-only fields, through a database function
// (players can't read licence or hidden-reason columns at all).
export async function fetchMyTurfs(): Promise<MyTurf[]> {
  const { data, error } = await supabase.rpc("my_turfs");
  if (error) throw new Error(error.message);
  return (data ?? []) as MyTurf[];
}

// ---------- Uploads ----------

export type PickedFile = {
  uri: string; // local file (phone) or blob: URL (web)
  mimeType?: string | null;
  size?: number | null; // bytes, when the picker knows it
  name?: string | null;
};

function extensionFor(file: PickedFile): { ext: string; contentType: string } {
  const type = (file.mimeType ?? "").toLowerCase();
  const fromName = (file.name ?? file.uri).split("?")[0].split(".").pop()?.toLowerCase() ?? "";
  if (type === "application/pdf" || fromName === "pdf") return { ext: "pdf", contentType: "application/pdf" };
  if (type === "image/png" || fromName === "png") return { ext: "png", contentType: "image/png" };
  if (type === "image/webp" || fromName === "webp") return { ext: "webp", contentType: "image/webp" };
  return { ext: "jpg", contentType: "image/jpeg" };
}

async function upload(bucket: "licences" | "media", path: string, file: PickedFile, contentType: string) {
  if (file.size && file.size > MAX_FILE_BYTES) {
    throw new Error("That file is bigger than 5 MB. Please choose a smaller one.");
  }
  // Read the picked file into memory and send its bytes to Storage.
  const bytes = await readFileBytes(file.uri);
  if (bytes.byteLength > MAX_FILE_BYTES) {
    throw new Error("That file is bigger than 5 MB. Please choose a smaller one.");
  }
  const { error } = await supabase.storage.from(bucket).upload(path, bytes, { contentType, upsert: false });
  if (error) throw new Error(error.message);
}

// Licence -> PRIVATE bucket, at {your user id}/{random uuid}.{ext}.
// The random name means nobody can guess the path of anyone's licence.
// Photos are first shrunk to max 1600 px wide JPEGs (readable but small) for
// the AI document check. PDFs are stored as they are (not checked).
export async function uploadLicence(ownerId: string, file: PickedFile): Promise<string> {
  const { ext, contentType } = extensionFor(file);
  if (ext === "webp") throw new Error("Licence must be a JPG, PNG or PDF.");
  if (ext === "pdf") {
    const path = `${ownerId}/${randomUUID()}.pdf`;
    await upload("licences", path, file, contentType);
    return path;
  }
  const photo = await prepareLicencePhoto(file.uri);
  const path = `${ownerId}/${randomUUID()}.jpg`;
  await upload("licences", path, { ...photo, size: null }, photo.mimeType);
  return path;
}

// Upload a new licence for a live turf (e.g. after "Delete my documents", or
// a sharper photo). The old file is deleted and the old check result cleared.
export async function replaceLicence(ownerId: string, turfId: string, file: PickedFile): Promise<string> {
  const path = await uploadLicence(ownerId, file);
  const { data: oldPath, error } = await supabase.rpc("replace_my_licence", {
    p_turf_id: turfId,
    p_licence_path: path,
  });
  if (error) {
    await supabase.storage.from("licences").remove([path]); // don't leave an orphan file
    throw new Error(error.message);
  }
  if (oldPath) await supabase.storage.from("licences").remove([oldPath as string]);
  return path;
}

// Turf photo -> public "media" bucket, inside your own folder.
export async function uploadTurfPhoto(ownerId: string, file: PickedFile): Promise<string> {
  const { ext, contentType } = extensionFor(file);
  if (ext === "pdf") throw new Error("Photos must be images.");
  const path = `${ownerId}/turfs/${randomUUID()}.${ext}`;
  await upload("media", path, file, contentType);
  return path;
}

// ---------- Edit prices + photos (any time, 019_edit_turf.sql) ----------

export type TurfEditable = {
  max_players: number;
  price_per_person: number;
  price_per_hour: number;
  photo_paths: string[];
  open_hour: number; // read-only here; used by "Close turf" / tournaments to offer the right hours
  close_hour: number;
  name: string;
  sports: Sport[];
};

export async function fetchTurfEditable(turfId: string): Promise<TurfEditable> {
  const { data, error } = await supabase
    .from("turfs")
    .select("max_players, price_per_person, price_per_hour, photo_paths, open_hour, close_hour, name, sports")
    .eq("id", turfId)
    .single();
  if (error) throw new Error(error.message);
  return data as TurfEditable;
}

// A photo in the edit form: one already saved, or one just picked (uploaded on Save).
export type EditPhoto = { saved: string } | { picked: PickedFile; key: string };

// Uploads the new photos, saves everything in one database call, then deletes
// the photo files you removed. If saving fails, the new uploads are removed.
export async function saveTurfEdits(input: {
  ownerId: string;
  turfId: string;
  maxPlayers: number;
  pricePerPerson: number;
  pricePerHour: number;
  photos: EditPhoto[];
  originalPaths: string[];
}): Promise<void> {
  const uploaded: string[] = [];
  try {
    const paths: string[] = [];
    for (const photo of input.photos) {
      if ("saved" in photo) {
        paths.push(photo.saved);
      } else {
        const path = await uploadTurfPhoto(input.ownerId, photo.picked);
        uploaded.push(path);
        paths.push(path);
      }
    }
    const { error } = await supabase.rpc("update_turf_details", {
      p_turf_id: input.turfId,
      p_max_players: input.maxPlayers,
      p_price_per_person: input.pricePerPerson,
      p_price_per_hour: input.pricePerHour,
      p_photo_paths: paths,
    });
    // The fair-price rule's message starts with "[step:3] " (for the listing form): drop it here.
    if (error) throw new Error(error.message.replace(/^\[step:\d\]\s*/, ""));

    const removed = input.originalPaths.filter((p) => !paths.includes(p));
    if (removed.length > 0) await supabase.storage.from("media").remove(removed);
  } catch (e) {
    if (uploaded.length > 0) await supabase.storage.from("media").remove(uploaded);
    throw e;
  }
}

// ---------- Close the turf for a day / some hours (020_close_turf.sql) ----------

export type ClosePreview = {
  free_hours: number; // will close straight away
  booked_hours: number; // have bookings: cancel them or keep them
  already_closed: number;
  players: number; // in the booked hours
  amount: number; // paid for the booked hours (refunded if cancelled)
};

export async function previewCloseTurf(turfId: string, fromIso: string, toIso: string): Promise<ClosePreview> {
  const { data, error } = await supabase.rpc("preview_close_turf", {
    p_turf_id: turfId,
    p_from: fromIso,
    p_to: toIso,
  });
  if (error) throw new Error(error.message);
  return data as ClosePreview;
}

export type CloseResult = { closed: number; cancelled: number; refunded: number; kept: number };

export async function closeTurfHours(
  turfId: string,
  fromIso: string,
  toIso: string,
  cancelBooked: boolean
): Promise<CloseResult> {
  const { data, error } = await supabase.rpc("close_turf_hours", {
    p_turf_id: turfId,
    p_from: fromIso,
    p_to: toIso,
    p_cancel_booked: cancelBooked,
  });
  if (error) throw new Error(error.message);
  if (cancelBooked) sendRefundsNow(); // players get their full money back
  return data as CloseResult;
}

export async function reopenTurfHours(turfId: string, fromIso: string, toIso: string): Promise<void> {
  const { error } = await supabase.rpc("reopen_turf_hours", { p_turf_id: turfId, p_from: fromIso, p_to: toIso });
  if (error) throw new Error(error.message);
}

// A run of back-to-back closed hours on one day, e.g. Sat 29 Nov, 2 PM - 8 PM.
export type ClosedRange = { fromIso: string; toIso: string };

// Upcoming closed hours of a turf, joined into ranges (one per run of hours).
export async function fetchClosedRanges(turfId: string): Promise<ClosedRange[]> {
  const { data, error } = await supabase
    .from("slots")
    .select("starts_at, ends_at")
    .eq("turf_id", turfId)
    .eq("closed", true)
    .gt("starts_at", new Date().toISOString())
    .order("starts_at");
  if (error) throw new Error(error.message);

  const ranges: ClosedRange[] = [];
  for (const row of data ?? []) {
    const last = ranges[ranges.length - 1];
    // This hour starts exactly when the previous range ends: extend that range.
    if (last && new Date(last.toIso).getTime() === new Date(row.starts_at).getTime()) {
      last.toIso = row.ends_at;
    } else {
      ranges.push({ fromIso: row.starts_at, toIso: row.ends_at });
    }
  }
  return ranges;
}

// ---------- Submit ----------

export type TurfDraft = {
  name: string;
  sports: Sport[];
  isOutdoor: boolean;
  address: string;
  lat: number;
  lng: number;
  lengthM: number;
  widthM: number;
  maxPlayers: number;
  pricePerPerson: number;
  pricePerHour: number;
  openHour: number;
  closeHour: number;
  licenceNumber: string;
  licencePath: string;
  photoPaths: string[];
};

export class SubmitTurfError extends Error {
  constructor(
    message: string,
    public step: number | null // which form step to show it on
  ) {
    super(message);
  }
}

// Runs every automatic check in the database (submit_turf). Errors look like
// "[step:4] This licence number is already used..."; we split off the step.
export async function submitTurf(draft: TurfDraft): Promise<string> {
  const { data, error } = await supabase.rpc("submit_turf", {
    p_name: draft.name,
    p_sports: draft.sports,
    p_is_outdoor: draft.isOutdoor,
    p_address: draft.address,
    p_lat: draft.lat,
    p_lng: draft.lng,
    p_length_m: draft.lengthM,
    p_width_m: draft.widthM,
    p_max_players: draft.maxPlayers,
    p_price_per_person: draft.pricePerPerson,
    p_price_per_hour: draft.pricePerHour,
    p_open_hour: draft.openHour,
    p_close_hour: draft.closeHour,
    p_licence_number: draft.licenceNumber,
    p_licence_path: draft.licencePath,
    p_photo_paths: draft.photoPaths,
  });
  if (error) {
    const match = error.message.match(/^\[step:(\d)\]\s*(.*)$/s);
    throw match ? new SubmitTurfError(match[2], Number(match[1])) : new SubmitTurfError(error.message, null);
  }
  return data as string;
}

// ---------- Licence: view and delete ----------

// A link to the licence that stops working after 60 seconds. Storage only
// creates it if the security rules let YOU read that file (your own folder).
export async function openLicence(path: string): Promise<void> {
  const { data, error } = await supabase.storage.from("licences").createSignedUrl(path, 60);
  if (error || !data) throw new Error(error?.message ?? "Couldn't open the licence.");
  if (Platform.OS === "web") {
    window.open(data.signedUrl, "_blank", "noopener");
  } else {
    await Linking.openURL(data.signedUrl);
  }
}

// "Delete my documents": remove the file from Storage, then clear the saved
// path and any document-check result in the database.
export async function deleteMyDocuments(turfId: string, licencePath: string): Promise<void> {
  const { error: removeError } = await supabase.storage.from("licences").remove([licencePath]);
  if (removeError) throw new Error(removeError.message);
  const { error } = await supabase.rpc("clear_my_licence", { p_turf_id: turfId });
  if (error) throw new Error(error.message);
}

// ---------- Reports (players) ----------

export type ReportReason = "fake" | "wrong_location" | "closed" | "other";

export async function reportTurf(turfId: string, reason: ReportReason): Promise<"reported" | "hidden"> {
  const { data, error } = await supabase.rpc("report_turf", { p_turf_id: turfId, p_reason: reason });
  if (error) throw new Error(error.message);
  return data as "reported" | "hidden";
}
