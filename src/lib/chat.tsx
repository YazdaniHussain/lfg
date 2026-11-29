// Chat with anyone, like Instagram DMs (038-040).
// Players appear as @username, owners by their owner name. No phone numbers
// or emails ever. Photos/videos live in the PRIVATE "chat-media" bucket and
// are opened with short-lived signed links. Every write goes through a
// checked database function; the app only reads its own chats.

import { randomUUID } from "expo-crypto";
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";

import { useAuth } from "@/lib/auth";
import { readFileBytes } from "@/lib/read-file";
import { supabase } from "@/lib/supabase";

export type MessageKind =
  | "text"
  | "photo"
  | "video"
  | "gif"
  | "sticker"
  | "drawing"
  | "booking"
  | "tournament"
  | "huddle"
  | "snap"
  | "photo_sticker";

export type Stroke = { color: string; width: number; points: number[] }; // points: x,y,x,y... in 0..1000
export type SnapStamp = { turf: string | null; time: string; sky: string };
// A sticker made from a photo (041): the look is redrawn by the app.
export type PhotoStickerStyle = { shape: "circle" | "rounded" | "diecut"; top?: string; bottom?: string };

export type ChatMessage = {
  id: string;
  conversation_id: string;
  sender_id: string;
  kind: MessageKind;
  body: string | null;
  media_path: string | null;
  gif_url: string | null;
  sticker: string | null;
  drawing: { strokes: Stroke[] } | null;
  booking_code: string | null;
  tournament_id: string | null;
  huddle_id: string | null;
  expires_at: string | null;
  stamp: SnapStamp | PhotoStickerStyle | null; // snap stamp, or a photo sticker's look
  width: number | null;
  height: number | null;
  edited_at: string | null;
  deleted_at: string | null;
  created_at: string;
  pending?: boolean; // shown straight away while sending
};

export type ChatSummary = {
  id: string;
  other_id: string;
  other_kind: "player" | "owner";
  title: string; // @username or the owner's name
  avatar_path: string | null;
  turf_name: string | null; // set = an official turf chat
  is_request: boolean; // a request sent TO me
  last_message: string | null;
  last_message_at: string | null;
  last_from_me: boolean;
  unread: number;
  blocked_by_me: boolean;
  blocked_me: boolean;
};

export type ChatHeader = {
  other_id: string;
  other_kind: "player" | "owner";
  title: string;
  avatar_path: string | null;
  turf_name: string | null;
  status: "active" | "request" | "declined";
  is_request: boolean;
  i_started: boolean;
  blocked_by_me: boolean;
  blocked_me: boolean;
  other_read_at: string | null; // "Seen" (only once the chat is accepted)
};

const rpc = async <T,>(name: string, args?: Record<string, unknown>): Promise<T> => {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
};

// ---------- opening chats ----------
export const openChatWithPlayer = (username: string) => rpc<string>("open_chat_with_player", { p_username: username });
export const openChatWithOwner = (ownerId: string) => rpc<string>("open_chat_with_owner", { p_owner_id: ownerId });
export const openTurfChat = (turfId: string) => rpc<string>("open_turf_chat", { p_turf_id: turfId });

// ---------- reading ----------
export const fetchChats = () => rpc<ChatSummary[]>("get_my_chats").then((r) => r ?? []);
export const fetchChatHeader = (id: string) =>
  rpc<ChatHeader[]>("get_chat_header", { p_conversation_id: id }).then((r) => r?.[0] ?? null);
export const fetchChatMessages = (id: string) =>
  rpc<ChatMessage[]>("get_chat_messages", { p_conversation_id: id, p_limit: 300 }).then((r) => r ?? []);
export const fetchPlayedTogether = (id: string) =>
  rpc<{ games: number; last_turf: string | null; next_at: string | null; next_turf: string | null } | null>(
    "get_played_together",
    { p_conversation_id: id }
  );
export const bookingShareLeft = (code: string) =>
  rpc<{ players: number; shared_with: number; left_to_share: number }[]>("booking_share_left", { p_code: code }).then(
    (r) => r?.[0] ?? null
  );

// ---------- writing ----------
export type OutgoingMessage = {
  kind: MessageKind;
  body?: string;
  media_path?: string;
  gif_url?: string;
  sticker?: string;
  drawing?: { strokes: Stroke[] };
  booking_code?: string;
  tournament_id?: string;
  huddle_id?: string;
  expires_at?: string;
  stamp?: SnapStamp | PhotoStickerStyle;
  width?: number;
  height?: number;
};

export function sendChatMessage(conversationId: string, m: OutgoingMessage): Promise<ChatMessage> {
  return rpc<ChatMessage>("send_chat_message", {
    p_conversation_id: conversationId,
    p_kind: m.kind,
    p_body: m.body ?? null,
    p_media_path: m.media_path ?? null,
    p_gif_url: m.gif_url ?? null,
    p_sticker: m.sticker ?? null,
    p_drawing: m.drawing ?? null,
    p_booking_code: m.booking_code ?? null,
    p_width: m.width ?? null,
    p_height: m.height ?? null,
    p_tournament_id: m.tournament_id ?? null,
    p_huddle_id: m.huddle_id ?? null,
    p_expires_at: m.expires_at ?? null,
    p_stamp: m.stamp ?? null,
  });
}

export const editChatMessage = (id: string, body: string) => rpc<ChatMessage>("edit_chat_message", { p_message_id: id, p_body: body });
export const hideChatMessage = (id: string) => rpc<void>("hide_chat_message", { p_message_id: id });
export const clearChatForMe = (id: string) => rpc<void>("clear_chat_for_me", { p_conversation_id: id });
export const markChatRead = (id: string) => rpc<void>("mark_chat_read", { p_conversation_id: id });
export const respondChatRequest = (id: string, accept: boolean) =>
  rpc<void>("respond_chat_request", { p_conversation_id: id, p_accept: accept });
export const setChatBlocked = (id: string, block: boolean) => rpc<void>("set_chat_blocked", { p_conversation_id: id, p_block: block });

// Delete for everyone: the database wipes the message and hands back the
// photo/video path, which we then delete from storage too.
export async function unsendChatMessage(id: string): Promise<void> {
  const path = await rpc<string | null>("unsend_chat_message", { p_message_id: id });
  if (path) await supabase.storage.from("chat-media").remove([path]);
}

// ---------- photos / videos ----------
// Upload into {chat}/{me}/{random}.{ext}; storage rules only allow the two
// people in that chat, and only into their own subfolder.
export async function uploadChatMedia(conversationId: string, me: string, uri: string, contentType: string): Promise<string> {
  const ext = contentType === "video/mp4" ? "mp4" : contentType === "video/quicktime" ? "mov" : contentType === "image/png" ? "png" : "jpg";
  const path = `${conversationId}/${me}/${randomUUID()}.${ext}`;
  const bytes = await readFileBytes(uri);
  if (bytes.byteLength > 25 * 1024 * 1024) throw new Error("That file is bigger than 25 MB.");
  const { error } = await supabase.storage.from("chat-media").upload(path, bytes, { contentType, upsert: false });
  if (error) throw new Error(error.message);
  return path;
}

// Short-lived links to private chat media, cached for the session.
const signed = new Map<string, { url: string; until: number }>();
export async function chatMediaUrl(path: string): Promise<string | null> {
  const hit = signed.get(path);
  if (hit && hit.until > Date.now()) return hit.url;
  const { data, error } = await supabase.storage.from("chat-media").createSignedUrl(path, 3600);
  if (error || !data) return null; // e.g. an expired Pitch Report: storage refuses it
  signed.set(path, { url: data.signedUrl, until: Date.now() + 55 * 60 * 1000 });
  return data.signedUrl;
}

// ---------- live ----------
// New and changed messages in one chat (edits, deletes for everyone).
export function useLiveMessages(
  conversationId: string | undefined,
  onInsert: (m: ChatMessage) => void,
  onUpdate: (m: ChatMessage) => void
) {
  const channelId = useId();
  const ins = useRef(onInsert);
  const upd = useRef(onUpdate);
  useEffect(() => {
    ins.current = onInsert;
    upd.current = onUpdate;
  }, [onInsert, onUpdate]);

  useEffect(() => {
    if (!conversationId) return;
    const filter = `conversation_id=eq.${conversationId}`;
    const channel = supabase
      .channel(`chat:${conversationId}:${channelId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter }, (p) => ins.current(p.new as ChatMessage))
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages", filter }, (p) => upd.current(p.new as ChatMessage))
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [conversationId, channelId]);
}

// Something changed in one chat row (the other person read it, blocked...).
export function useLiveConversation(conversationId: string | undefined, onChange: () => void) {
  const channelId = useId();
  const cb = useRef(onChange);
  useEffect(() => {
    cb.current = onChange;
  }, [onChange]);
  useEffect(() => {
    if (!conversationId) return;
    const channel = supabase
      .channel(`conv:${conversationId}:${channelId}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "conversations", filter: `id=eq.${conversationId}` }, () =>
        cb.current()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [conversationId, channelId]);
}

// ---------- the badge on the Chats tab ----------
type ChatContextValue = { unreadChats: number; requests: number; refreshBadge: () => void };
const ChatContext = createContext<ChatContextValue>({ unreadChats: 0, requests: 0, refreshBadge: () => {} });

export function ChatProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const [badge, setBadge] = useState({ unreadChats: 0, requests: 0 });

  const refreshBadge = useCallback(() => {
    if (!userId) return;
    supabase.rpc("get_chat_badge").then(({ data }) => {
      const row = (data as { unread_chats: number; requests: number }[] | null)?.[0];
      setBadge({ unreadChats: row?.unread_chats ?? 0, requests: row?.requests ?? 0 });
    });
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    refreshBadge();
    const channel = supabase
      .channel(`chat-badge:${userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, () => refreshBadge())
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "conversations" }, () => refreshBadge())
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "conversations" }, () => refreshBadge())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, refreshBadge]);

  const value = userId ? { ...badge, refreshBadge } : { unreadChats: 0, requests: 0, refreshBadge };
  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat() {
  return useContext(ChatContext);
}
