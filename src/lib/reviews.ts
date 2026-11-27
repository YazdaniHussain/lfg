// Reviews: optional, after a game you played. Stars, optional text, up to 3
// photos. All checks happen in the database (add_review in 016_reviews.sql).

import { randomUUID } from "expo-crypto";

import { readFileBytes } from "@/lib/read-file";
import { supabase } from "@/lib/supabase";

export const MAX_REVIEW_PHOTOS = 3;
export const MAX_REVIEW_TEXT = 500;
const MAX_FILE_BYTES = 5 * 1024 * 1024; // the media bucket's limit

export type TurfReview = {
  id: string;
  stars: number;
  body: string | null;
  photo_paths: string[];
  created_at: string;
  username: string | null; // null for private players
  avatar_path: string | null;
  is_private: boolean;
};

// Latest reviews of a turf (anyone can read; private players show as "Private player").
export async function fetchTurfReviews(turfId: string): Promise<TurfReview[]> {
  const { data, error } = await supabase.rpc("get_turf_reviews", { p_turf_id: turfId });
  if (error) throw new Error(error.message);
  return (data ?? []) as TurfReview[];
}

export type MyReview = {
  id: string;
  booking_id: string;
  stars: number;
  body: string | null;
  photo_paths: string[];
};

// Your own reviews, keyed by booking (the database only returns yours).
export async function fetchMyReviews(): Promise<Map<string, MyReview>> {
  const { data, error } = await supabase.from("reviews").select("id, booking_id, stars, body, photo_paths");
  if (error) throw new Error(error.message);
  return new Map(((data ?? []) as MyReview[]).map((r) => [r.booking_id, r]));
}

export async function fetchMyReview(bookingId: string): Promise<MyReview | null> {
  const { data, error } = await supabase
    .from("reviews")
    .select("id, booking_id, stars, body, photo_paths")
    .eq("booking_id", bookingId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as MyReview | null;
}

// A photo picked on the phone, not uploaded yet.
export type LocalPhoto = { uri: string; mimeType?: string | null };

// Upload into YOUR folder: media/{your id}/reviews/{random}.jpg
async function uploadReviewPhoto(userId: string, photo: LocalPhoto): Promise<string> {
  const type = (photo.mimeType ?? "").toLowerCase();
  const ext = type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg";
  const contentType = ext === "jpg" ? "image/jpeg" : `image/${ext}`;
  const bytes = await readFileBytes(photo.uri);
  if (bytes.byteLength > MAX_FILE_BYTES) throw new Error("One photo is bigger than 5 MB. Please pick a smaller one.");

  const path = `${userId}/reviews/${randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("media").upload(path, bytes, { contentType, upsert: false });
  if (error) throw new Error(error.message);
  return path;
}

async function removePhotos(paths: string[]) {
  if (paths.length > 0) await supabase.storage.from("media").remove(paths);
}

// Photos are uploaded only when you post (so nothing is left behind if you
// change your mind). If the database says no, the uploaded files are removed.
export async function postReview(input: {
  userId: string;
  bookingId: string;
  stars: number;
  body: string;
  photos: LocalPhoto[];
}): Promise<void> {
  const uploaded: string[] = [];
  try {
    for (const photo of input.photos.slice(0, MAX_REVIEW_PHOTOS)) {
      uploaded.push(await uploadReviewPhoto(input.userId, photo));
    }
    const { error } = await supabase.rpc("add_review", {
      p_booking_id: input.bookingId,
      p_stars: input.stars,
      p_body: input.body.trim() || null,
      p_photo_paths: uploaded,
    });
    if (error) throw new Error(error.message);
  } catch (e) {
    await removePhotos(uploaded);
    throw e;
  }
}

// Deletes the review, then its photo files from your folder.
export async function deleteReview(reviewId: string): Promise<void> {
  const { data, error } = await supabase.rpc("delete_review", { p_review_id: reviewId });
  if (error) throw new Error(error.message);
  await removePhotos((data ?? []) as string[]);
}

// Takes one photo off your review, then deletes the file from your folder.
export async function removeReviewPhoto(reviewId: string, path: string): Promise<void> {
  const { error } = await supabase.rpc("remove_review_photo", { p_review_id: reviewId, p_path: path });
  if (error) throw new Error(error.message);
  await removePhotos([path]);
}

// Clears your review's text; the stars and photos stay.
export async function removeReviewComment(reviewId: string): Promise<void> {
  const { error } = await supabase.rpc("remove_review_comment", { p_review_id: reviewId });
  if (error) throw new Error(error.message);
}

// 4.333 -> 4.3; null when nobody has rated yet.
export function averageRating(sum: number, count: number): number | null {
  return count > 0 ? Math.round((sum / count) * 10) / 10 : null;
}

export const STAR_WORDS = ["", "Bad", "Meh", "Okay", "Good", "Loved it"]; // index = stars
