import { randomUUID } from "expo-crypto";
import { Linking, Platform } from "react-native";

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
  doc_check_status: "verified" | "mismatch" | null;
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
  const bytes = await fetch(file.uri).then((r) => r.arrayBuffer());
  if (bytes.byteLength > MAX_FILE_BYTES) {
    throw new Error("That file is bigger than 5 MB. Please choose a smaller one.");
  }
  const { error } = await supabase.storage.from(bucket).upload(path, bytes, { contentType, upsert: false });
  if (error) throw new Error(error.message);
}

// Licence -> PRIVATE bucket, at {your user id}/{random uuid}.{ext}.
// The random name means nobody can guess the path of anyone's licence.
export async function uploadLicence(ownerId: string, file: PickedFile): Promise<string> {
  const { ext, contentType } = extensionFor(file);
  if (ext === "webp") throw new Error("Licence must be a JPG, PNG or PDF.");
  const path = `${ownerId}/${randomUUID()}.${ext}`;
  await upload("licences", path, file, contentType);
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
