// Owner updates on a turf (029_posts.sql). Anyone reads; only the owner posts
// or deletes, through database functions.

import { randomUUID } from "expo-crypto";

import { readFileBytes } from "@/lib/read-file";
import { supabase } from "@/lib/supabase";

export const MAX_POST_TEXT = 500;
export const MAX_POST_PHOTOS = 4;

export type TurfPost = {
  id: string;
  turf_id: string;
  body: string | null;
  photo_paths: string[];
  created_at: string;
};

// Newest first.
export async function fetchTurfPosts(turfId: string, limit = 20): Promise<TurfPost[]> {
  const { data, error } = await supabase
    .from("turf_posts")
    .select("id, turf_id, body, photo_paths, created_at")
    .eq("turf_id", turfId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []) as TurfPost[];
}

export type LocalPhoto = { uri: string; mimeType?: string | null };

// Upload into the owner's own folder: media/{owner}/posts/{random}.jpg
async function uploadPostPhoto(ownerId: string, photo: LocalPhoto): Promise<string> {
  const type = (photo.mimeType ?? "").toLowerCase();
  const ext = type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg";
  const bytes = await readFileBytes(photo.uri);
  if (bytes.byteLength > 5 * 1024 * 1024) throw new Error("One photo is bigger than 5 MB. Please pick a smaller one.");
  const path = `${ownerId}/posts/${randomUUID()}.${ext}`;
  const { error } = await supabase.storage
    .from("media")
    .upload(path, bytes, { contentType: ext === "jpg" ? "image/jpeg" : `image/${ext}` });
  if (error) throw new Error(error.message);
  return path;
}

// Photos upload only when you post; if the database says no, they're removed again.
export async function createTurfPost(input: {
  ownerId: string;
  turfId: string;
  body: string;
  photos: LocalPhoto[];
}): Promise<void> {
  const uploaded: string[] = [];
  try {
    for (const photo of input.photos.slice(0, MAX_POST_PHOTOS)) {
      uploaded.push(await uploadPostPhoto(input.ownerId, photo));
    }
    const { error } = await supabase.rpc("create_turf_post", {
      p_turf_id: input.turfId,
      p_body: input.body.trim() || null,
      p_photo_paths: uploaded,
    });
    if (error) throw new Error(error.message);
  } catch (e) {
    if (uploaded.length > 0) await supabase.storage.from("media").remove(uploaded);
    throw e;
  }
}

// Deletes the update, then its photo files.
export async function deleteTurfPost(postId: string): Promise<void> {
  const { data, error } = await supabase.rpc("delete_turf_post", { p_post_id: postId });
  if (error) throw new Error(error.message);
  const photos = (data ?? []) as string[];
  if (photos.length > 0) await supabase.storage.from("media").remove(photos);
}
