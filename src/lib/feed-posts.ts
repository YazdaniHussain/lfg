// Posts (056, not the owners' turf "Updates" in posts.ts): 1-5 photos + caption + optional turf tag, for players and
// owners. Photos are in the PRIVATE "posts" bucket; links are short-lived
// and only work for people allowed to see the post.

import { randomUUID } from "expo-crypto";
import { useEffect, useState } from "react";

import { shrinkPhoto } from "@/lib/chat-media-prep";
import { readFileBytes } from "@/lib/read-file";
import { webBaseUrl } from "@/lib/share";
import { supabase } from "@/lib/supabase";

const rpc = async <T>(name: string, args?: Record<string, unknown>): Promise<T> => {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
};

export type Post = {
  id: string;
  user_id: string;
  author: string; // "@arjun_7", or an owner's name
  username: string | null; // players only
  is_owner: boolean;
  avatar_path: string | null;
  caption: string | null;
  media_paths: string[];
  ratio: number; // width / height (0.8 tall ... 1.91 wide)
  turf_id: string | null;
  turf_name: string | null;
  likes: number;
  comments: number;
  liked: boolean;
  mine: boolean;
  turf_mine: boolean; // I own the tagged turf (I can remove the tag)
  created_at: string;
};

export type PostComment = {
  id: string;
  user_id: string;
  name: string;
  username: string | null;
  is_owner: boolean;
  avatar_path: string | null;
  body: string;
  created_at: string;
  can_delete: boolean;
};

export type PostLiker = { user_id: string; name: string; username: string | null; is_owner: boolean; avatar_path: string | null };

export const fetchPost = (id: string) => rpc<Post | null>("get_post", { p_post_id: id });
export const fetchUserPosts = (who: { userId?: string; username?: string }) =>
  rpc<Post[]>("get_user_posts", { p_user_id: who.userId ?? null, p_username: who.username ?? null }).then((r) => r ?? []);
export const fetchTaggedPosts = (turfId: string, limit = 30) =>
  rpc<Post[]>("get_turf_posts", { p_turf_id: turfId, p_limit: limit }).then((r) => r ?? []);
export const fetchFeed = (before: string | null = null) => rpc<Post[]>("get_feed", { p_before: before, p_limit: 20 }).then((r) => r ?? []);
export const likePost = (id: string, like: boolean) => rpc<void>("like_post", { p_post_id: id, p_like: like });
export const fetchPostLikers = (id: string) => rpc<PostLiker[]>("get_post_likers", { p_post_id: id }).then((r) => r ?? []);
export const commentPost = (id: string, body: string) => rpc<void>("comment_post", { p_post_id: id, p_body: body });
export const fetchPostComments = (id: string) => rpc<PostComment[]>("get_post_comments", { p_post_id: id }).then((r) => r ?? []);
export const deletePostComment = (id: string) => rpc<void>("delete_post_comment", { p_comment_id: id });
export const untagPost = (id: string) => rpc<void>("untag_post", { p_post_id: id });

// Delete my post, then its photos.
export async function deletePost(id: string) {
  const paths = await rpc<string[] | null>("delete_post", { p_post_id: id });
  if (paths?.length) await supabase.storage.from("posts").remove(paths);
}

// Shrink each photo, upload into my folder, then save the post.
export async function createPost(p: { me: string; uris: string[]; caption: string; turfId: string | null }): Promise<string> {
  const paths: string[] = [];
  let ratio = 1;
  try {
    for (const [i, uri] of p.uris.entries()) {
      const photo = await shrinkPhoto(uri);
      if (i === 0) ratio = photo.width / Math.max(1, photo.height); // the first photo sets the shape
      const path = `${p.me}/${randomUUID()}.jpg`;
      const { error } = await supabase.storage
        .from("posts")
        .upload(path, await readFileBytes(photo.uri), { contentType: "image/jpeg", upsert: false });
      if (error) throw new Error(error.message);
      paths.push(path);
    }
    return await rpc<string>("create_post", {
      p_caption: p.caption,
      p_media_paths: paths,
      p_ratio: Math.min(1.91, Math.max(0.8, ratio)),
      p_turf_id: p.turfId,
    });
  } catch (e) {
    if (paths.length) await supabase.storage.from("posts").remove(paths); // don't leave files behind
    throw e;
  }
}

// A short-lived link to a post photo (cached for the session).
const signed = new Map<string, { url: string; until: number }>();
export async function postPhotoUrl(path: string): Promise<string | null> {
  const hit = signed.get(path);
  if (hit && hit.until > Date.now()) return hit.url;
  const { data, error } = await supabase.storage.from("posts").createSignedUrl(path, 3600);
  if (error || !data) return null;
  signed.set(path, { url: data.signedUrl, until: Date.now() + 55 * 60 * 1000 });
  return data.signedUrl;
}

export function usePostPhoto(path: string | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    postPhotoUrl(path).then((u) => {
      if (!cancelled) setUrl(u);
    });
    return () => {
      cancelled = true;
    };
  }, [path]);
  return path ? url : null;
}

// The link people can open (WhatsApp, copy, chats).
export const postLink = (id: string) => `${webBaseUrl()}/post/${id}`;

// Finds a post link inside a chat message (so the bubble can show "View post").
export function postIdInText(text: string | null | undefined): string | null {
  const m = text?.match(/\/post\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
  return m ? m[1] : null;
}
