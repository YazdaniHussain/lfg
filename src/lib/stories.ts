// Stories (051): photo / video for 24 hours, seen by your followers, people
// you follow, or one of your lists. Files are in the PRIVATE "stories"
// bucket; links are short-lived and only work for people allowed to see.

import { randomUUID } from "expo-crypto";
import { useEffect, useState } from "react";

import { shrinkPhoto } from "@/lib/chat-media-prep";
import { layoutDuration, layoutPaths, type Layout, type MediaItem } from "@/lib/story-layout";
import { readFileBytes } from "@/lib/read-file";
import { supabase } from "@/lib/supabase";

const rpc = async <T>(name: string, args?: Record<string, unknown>): Promise<T> => {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
};

export type Audience = "followers" | "following" | "list";

export type FeedRow = {
  user_id: string;
  name: string; // @username
  avatar_path: string | null;
  stories: number;
  latest_at: string;
  all_seen: boolean;
  is_me: boolean;
};

export type Story = {
  id: string;
  media_path: string | null;
  media_kind: "photo" | "video" | "layout";
  width: number | null;
  height: number | null;
  duration_ms: number | null;
  caption: string | null;
  audience: Audience;
  list_name: string | null; // mine only
  created_at: string;
  expires_at: string;
  seen: boolean;
  liked: boolean;
  comments: number;
  views: number | null; // mine only
  likes: number | null; // mine only
  layout: Layout | null; // 052: stories made in the editor
  media_paths: string[];
  live_comments: boolean; // 054: comments float over the story
};

export type ArchivedStory = Omit<Story, "seen" | "liked" | "live_comments"> & { views: number; likes: number };
export type Draft = { id: string; layout: Layout; media_paths: string[]; updated_at: string; expires_at: string };

export type StoryComment = {
  id: string;
  user_id: string;
  name: string;
  avatar_path: string | null;
  body: string;
  created_at: string;
  mine: boolean;
};
export type StoryViewer = {
  user_id: string;
  name: string;
  avatar_path: string | null;
  viewed_at: string;
  liked: boolean;
  commented: boolean;
};
export type StoryList = { id: string; name: string; members: number; usernames: string[] };

export const fetchStoryFeed = () => rpc<FeedRow[]>("get_story_feed").then((r) => r ?? []);
export const fetchUserStories = (userId: string) => rpc<Story[]>("get_user_stories", { p_user_id: userId }).then((r) => r ?? []);
export const markStoryViewed = (id: string) => rpc<void>("mark_story_viewed", { p_story_id: id });
export const likeStory = (id: string, like: boolean) => rpc<void>("like_story", { p_story_id: id, p_like: like });
export const commentStory = (id: string, body: string) => rpc<void>("comment_story", { p_story_id: id, p_body: body });
export const fetchStoryComments = (id: string) => rpc<StoryComment[]>("get_story_comments", { p_story_id: id }).then((r) => r ?? []);
// 054: a private reply goes to your chat with the story's owner.
export const replyStory = (id: string, body: string) => rpc<void>("reply_story", { p_story_id: id, p_body: body });
export const setStoryLiveComments = (id: string, on: boolean) => rpc<void>("set_story_live_comments", { p_story_id: id, p_on: on });
export const deleteStoryComment = (id: string) => rpc<void>("delete_story_comment", { p_comment_id: id });
export const fetchStoryViewers = (id: string) => rpc<StoryViewer[]>("get_story_viewers", { p_story_id: id }).then((r) => r ?? []);
export const fetchMyStoryLists = () => rpc<StoryList[]>("get_my_story_lists").then((r) => r ?? []);
export const saveStoryList = (id: string | null, name: string, usernames: string[]) =>
  rpc<string>("save_story_list", { p_list_id: id, p_name: name, p_usernames: usernames });
export const deleteStoryList = (id: string) => rpc<void>("delete_story_list", { p_list_id: id });

// Delete my story and its file.
export async function deleteStory(id: string) {
  const path = await rpc<string>("delete_story", { p_story_id: id });
  if (path) await supabase.storage.from("stories").remove([path]);
}

// Post: shrink photos, upload into my folder, then save the story.
export async function postStory(p: {
  me: string;
  uri: string;
  kind: "photo" | "video";
  mimeType?: string | null;
  width?: number;
  height?: number;
  durationMs?: number | null;
  caption: string;
  audience: Audience;
  listId: string | null;
}): Promise<string> {
  let uri = p.uri;
  let width = p.width;
  let height = p.height;
  let contentType = "image/jpeg";
  let ext = "jpg";
  if (p.kind === "photo") {
    const photo = await shrinkPhoto(p.uri);
    uri = photo.uri;
    width = photo.width;
    height = photo.height;
  } else {
    contentType = p.mimeType === "video/quicktime" ? "video/quicktime" : "video/mp4";
    ext = contentType === "video/quicktime" ? "mov" : "mp4";
  }
  const bytes = await readFileBytes(uri);
  if (bytes.byteLength > 50 * 1024 * 1024) throw new Error("That video is bigger than 50 MB.");
  const path = `${p.me}/${randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("stories").upload(path, bytes, { contentType, upsert: false });
  if (error) throw new Error(error.message);
  try {
    return await rpc<string>("post_story", {
      p_media_path: path,
      p_media_kind: p.kind,
      p_width: width ?? null,
      p_height: height ?? null,
      p_duration_ms: p.durationMs ?? null,
      p_caption: p.caption,
      p_audience: p.audience,
      p_list_id: p.audience === "list" ? p.listId : null,
    });
  } catch (e) {
    await supabase.storage.from("stories").remove([path]); // don't leave the file behind
    throw e;
  }
}

// A short-lived link to a story file (cached for the session).
const signed = new Map<string, { url: string; until: number }>();
export async function storyUrl(path: string): Promise<string | null> {
  const hit = signed.get(path);
  if (hit && hit.until > Date.now()) return hit.url;
  const { data, error } = await supabase.storage.from("stories").createSignedUrl(path, 3600);
  if (error || !data) return null;
  signed.set(path, { url: data.signedUrl, until: Date.now() + 55 * 60 * 1000 });
  return data.signedUrl;
}

export function useStoryUrl(path: string | null) {
  const [url, setUrl] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    storyUrl(path).then((u) => {
      if (!cancelled) setUrl(u);
    });
    return () => {
      cancelled = true;
    };
  }, [path]);
  return path ? url : null;
}

// How long a story stays up (24 hours is the most).
export const STORY_HOURS = [1, 3, 6, 8, 12, 24];

// "Ends in 5h" / "Ends in 40m"
export function endsIn(expiresAt: string) {
  const mins = Math.max(0, Math.round((new Date(expiresAt).getTime() - Date.now()) / 60000));
  return mins >= 60 ? `Ends in ${Math.round(mins / 60)}h` : `Ends in ${mins}m`;
}

export const AUDIENCE_LABEL: Record<Audience, string> = {
  followers: "All followers",
  following: "People I follow",
  list: "A list",
};

// ---------- 052: editor stories, drafts, archive ----------

// Upload every photo / video the layout still has only on this phone, and
// return the layout pointing at the uploaded files.
async function uploadLayout(me: string, layout: Layout, folder = ""): Promise<Layout> {
  const items = await Promise.all(
    layout.items.map(async (item) => {
      if (item.type !== "media" || !item.uri) return item;
      let uri = item.uri;
      let contentType = "image/jpeg";
      let ext = "jpg";
      if (item.png) {
        contentType = "image/png"; // keep it as it is (transparent sticker)
        ext = "png";
      } else if (item.kind === "photo") {
        uri = (await shrinkPhoto(item.uri)).uri;
      } else {
        contentType = item.mimeType === "video/quicktime" ? "video/quicktime" : "video/mp4";
        ext = contentType === "video/quicktime" ? "mov" : "mp4";
      }
      const bytes = await readFileBytes(uri);
      if (bytes.byteLength > 50 * 1024 * 1024) throw new Error("A video is bigger than 50 MB.");
      const path = `${me}/${folder}${randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from("stories").upload(path, bytes, { contentType, upsert: false });
      if (error) throw new Error(error.message);
      const uploaded: MediaItem = { ...item, path };
      delete uploaded.uri;
      return uploaded;
    })
  );
  // a photo background is uploaded the same way
  let bg = layout.bg;
  if (bg.kind === "photo" && bg.uri) {
    const photo = await shrinkPhoto(bg.uri);
    const path = `${me}/${folder}${randomUUID()}.jpg`;
    const { error } = await supabase.storage
      .from("stories")
      .upload(path, await readFileBytes(photo.uri), { contentType: "image/jpeg", upsert: false });
    if (error) throw new Error(error.message);
    bg = { kind: "photo", path, blur: bg.blur };
  }
  return { ...layout, bg, items };
}

export async function postLayoutStory(p: {
  me: string;
  layout: Layout;
  caption: string;
  audience: Audience;
  listId: string | null;
  draftId: string | null;
  hours: number; // 1-24
  liveComments: boolean;
}): Promise<string> {
  const layout = await uploadLayout(p.me, p.layout);
  return rpc<string>("post_story_layout", {
    p_layout: layout,
    p_media_paths: layoutPaths(layout),
    p_duration_ms: layoutDuration(layout),
    p_caption: p.caption,
    p_audience: p.audience,
    p_list_id: p.audience === "list" ? p.listId : null,
    p_draft_id: p.draftId,
    p_hours: p.hours,
    p_live_comments: p.liveComments,
  });
}

// Drafts: kept 7 days (each save starts the 7 days again).
export async function saveDraft(me: string, id: string | null, layout: Layout): Promise<{ id: string; layout: Layout }> {
  const uploaded = await uploadLayout(me, layout, "drafts/");
  const draftId = await rpc<string>("save_story_draft", { p_draft_id: id, p_layout: uploaded, p_media_paths: layoutPaths(uploaded) });
  return { id: draftId, layout: uploaded };
}
export const fetchDrafts = async (): Promise<Draft[]> => {
  const { data, error } = await supabase
    .from("story_drafts")
    .select("id, layout, media_paths, updated_at, expires_at")
    .order("updated_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as Draft[];
};
export async function deleteDraft(id: string) {
  const paths = await rpc<string[]>("delete_story_draft", { p_draft_id: id });
  // files only used by the draft (not by a posted story) can go
  const draftOnly = (paths ?? []).filter((p) => p.includes("/drafts/"));
  if (draftOnly.length) await supabase.storage.from("stories").remove(draftOnly);
}

export const fetchStoryArchive = () => rpc<ArchivedStory[]>("get_my_story_archive", { p_story_id: null }).then((r) => r ?? []);
