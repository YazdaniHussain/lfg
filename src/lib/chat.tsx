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
  | "photo_sticker"
  | "file"
  | "event" // a small centred line: "@riya set the chat background"
  | "poll" // 048
  | "voice" // 058: voice note
  | "location" // 058
  | "gift"; // 058: wrapped message (box, letter, time capsule, secret)

export type Stroke = { color: string; width: number; points: number[]; brush?: "pen" | "arrow" | "highlighter" | "glow" }; // points: x,y,x,y... in 0..1000
// filter = the Pitch Report filter it was taken with ("chrome", "acid", ...), redrawn by the app.
export type SnapStamp = { turf: string | null; time: string; sky: string; filter?: string };
// A shared document (042): its name, size in bytes and type.
export type FileInfo = { name: string; size: number | null; type: string };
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
  stamp: SnapStamp | PhotoStickerStyle | FileInfo | VoiceStamp | LocationStamp | GiftStamp | null; // depends on the kind
  saved_by: string | null; // a Pitch Report someone saved (then it never disappears)
  saved_at: string | null;
  reply_to: string | null; // 046: the message this one replies to
  pinned_at: string | null; // pinned for both people
  pinned_by: string | null;
  disappears_at: string | null; // disappearing messages: gone after this
  poll_id: string | null; // 048: kind "poll"
  effect?: MessageEffect | null; // 057: plays full screen when it arrives
  bubble?: BubbleStyle | null; // 061: glow / hearts / tulips / fire / cake
  opened_at?: string | null; // 058: a gift was opened (first time)
  opened_by?: string | null;
  width: number | null;
  height: number | null;
  edited_at: string | null;
  deleted_at: string | null;
  created_at: string;
  pending?: boolean; // shown straight away while sending
};

export type ChatSummary = {
  id: string;
  other_id: string | null; // null for groups
  other_kind: "player" | "owner" | "group";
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
  pinned: boolean; // 046: my settings for this chat
  archived: boolean;
  favorite: boolean;
  locked: boolean; // the list shows no preview
  muted: boolean;
};

export type ChatHeader = {
  other_id: string | null; // null for groups
  other_kind: "player" | "owner" | "group";
  title: string; // nickname, else name, else @username
  other_name: string | null; // real name: accepted chats with public accounts, and owners
  other_username: string | null; // players only
  other_nickname: string | null; // the nickname given to them (both people see it)
  my_nickname: string | null; // the nickname given to me
  avatar_path: string | null;
  turf_name: string | null;
  status: "active" | "request" | "declined";
  is_request: boolean;
  i_started: boolean;
  blocked_by_me: boolean;
  blocked_me: boolean;
  other_read_at: string | null; // "Seen" (only once the chat is accepted)
  bg_key: string | null; // shared background, e.g. "aura:orbit"
  bg_path: string | null; // or a shared background photo (chat-media)
  hidden: boolean; // I hid this chat
  muted_until: string | null; // 046: just mine
  pinned: boolean;
  archived: boolean;
  favorite: boolean;
  locked: boolean;
  my_receipts: boolean | null; // null = my profile setting
  receipts_shown: boolean; // "Seen" is on in this chat (both allow it)
  disappear_seconds: number | null; // shared: 86400 / 604800 / 7776000
  is_group: boolean; // 048
  group_description: string | null;
  member_count: number;
  i_am_admin: boolean;
  only_admins_message: boolean;
  only_admins_edit: boolean;
};

export type Reaction = { message_id: string; user_id: string; emoji: string };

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
export const fetchHiddenChats = () => rpc<ChatSummary[]>("get_hidden_chats").then((r) => r ?? []);
export const fetchChatHeader = (id: string) => rpc<ChatHeader[]>("get_chat_header", { p_conversation_id: id }).then((r) => r?.[0] ?? null);
export const fetchChatMessages = (id: string) =>
  rpc<ChatMessage[]>("get_chat_messages", { p_conversation_id: id, p_limit: 300 }).then((r) => r ?? []);
export const fetchPlayedTogether = (id: string) =>
  rpc<{ games: number; last_turf: string | null; next_at: string | null; next_turf: string | null } | null>("get_played_together", {
    p_conversation_id: id,
  });
// Search text messages in one chat (both people), newest first.
export const searchChatMessages = (id: string, query: string) =>
  rpc<{ id: string; sender_id: string; body: string; created_at: string }[]>("search_chat_messages", {
    p_conversation_id: id,
    p_query: query,
  }).then((r) => r ?? []);
// Everything from a moment onwards (to jump to an older search result).
export const fetchChatMessagesSince = (id: string, since: string) =>
  rpc<ChatMessage[]>("get_chat_messages_since", { p_conversation_id: id, p_since: since }).then((r) => r ?? []);
// Photos, videos, files and saved Pitch Reports, newest first.
export const fetchChatMedia = (id: string) => rpc<ChatMessage[]>("get_chat_media", { p_conversation_id: id }).then((r) => r ?? []);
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
  stamp?: SnapStamp | PhotoStickerStyle | FileInfo;
  reply_to?: string; // replying to this message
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
    p_reply_to: m.reply_to ?? null,
  });
}

export const editChatMessage = (id: string, body: string) => rpc<ChatMessage>("edit_chat_message", { p_message_id: id, p_body: body });
export const hideChatMessage = (id: string) => rpc<void>("hide_chat_message", { p_message_id: id });
export const clearChatForMe = (id: string) => rpc<void>("clear_chat_for_me", { p_conversation_id: id });
export const markChatRead = (id: string) => rpc<void>("mark_chat_read", { p_conversation_id: id });
export const respondChatRequest = (id: string, accept: boolean) =>
  rpc<void>("respond_chat_request", { p_conversation_id: id, p_accept: accept });
// Save a Pitch Report in the chat so it doesn't disappear (both see who saved it).
export const saveSnap = (id: string) => rpc<void>("save_snap", { p_message_id: id });
export const setChatNickname = (id: string, forMe: boolean, nickname: string) =>
  rpc<void>("set_chat_nickname", { p_conversation_id: id, p_for_me: forMe, p_nickname: nickname });
export const setChatBackground = (id: string, bg: { key: string; label: string } | { path: string } | null) =>
  rpc<void>("set_chat_background", {
    p_conversation_id: id,
    p_key: bg && "key" in bg ? bg.key : null,
    p_label: bg && "key" in bg ? bg.label : null,
    p_path: bg && "path" in bg ? bg.path : null,
  });
export const setChatHidden = (id: string, hidden: boolean) => rpc<void>("set_chat_hidden", { p_conversation_id: id, p_hidden: hidden });
// ---------- 046: reactions, pins, my chat settings, chat lock ----------
export const fetchReactions = (conversationId: string) =>
  supabase
    .from("message_reactions")
    .select("message_id, user_id, emoji")
    .eq("conversation_id", conversationId)
    .then(({ data }) => (data ?? []) as Reaction[]);
export const reactMessage = (id: string, emoji: string | null) => rpc<void>("react_message", { p_message_id: id, p_emoji: emoji });
export const pinMessage = (id: string, pin: boolean) => rpc<void>("pin_message", { p_message_id: id, p_pin: pin });
export const setChatMuted = (id: string, until: string | null) => rpc<void>("set_chat_muted", { p_conversation_id: id, p_until: until });
export const setChatPinned = (id: string, on: boolean) => rpc<void>("set_chat_pinned", { p_conversation_id: id, p_pinned: on });
export const setChatArchived = (id: string, on: boolean) => rpc<void>("set_chat_archived", { p_conversation_id: id, p_archived: on });
// ---------- 057: special messages (effects + scheduled) ----------
export type MessageEffect = "confetti" | "love" | "fire" | "balls" | "sparkles";
export const MESSAGE_EFFECTS: { id: MessageEffect; emoji: string; label: string }[] = [
  { id: "confetti", emoji: "🎉", label: "Confetti" },
  { id: "love", emoji: "💖", label: "Love" },
  { id: "fire", emoji: "🔥", label: "Fire" },
  { id: "balls", emoji: "⚽", label: "Game on" },
  { id: "sparkles", emoji: "✨", label: "Sparkles" },
];
// 061: how a text message's bubble looks (for good).
export type BubbleStyle = "glow" | "hearts" | "tulips" | "fire" | "cake";
export const BUBBLE_STYLES: { id: BubbleStyle; emoji: string; label: string }[] = [
  { id: "glow", emoji: "💡", label: "Glow" },
  { id: "hearts", emoji: "💕", label: "Hearts" },
  { id: "tulips", emoji: "🌷", label: "Tulips" },
  { id: "fire", emoji: "🔥", label: "Fire" },
  { id: "cake", emoji: "🎂", label: "Cake" },
];
export type ScheduledMessage = {
  id: string;
  kind: "text" | "gift"; // 062: gifts can be scheduled too
  gift_style: GiftStyle | null;
  body: string;
  effect: MessageEffect | null;
  send_at: string;
  status: "pending" | "failed";
  error: string | null;
};

export const sendEffectMessage = (conversationId: string, body: string, effect: MessageEffect | null, bubble: BubbleStyle | null = null) =>
  rpc<ChatMessage>("send_effect_message", {
    p_conversation_id: conversationId,
    p_body: body,
    p_effect: effect,
    p_reply_to: null,
    p_bubble: bubble,
  });
export const scheduleMessage = (
  conversationId: string,
  body: string,
  effect: MessageEffect | null,
  sendAt: Date,
  bubble: BubbleStyle | null = null
) =>
  rpc<string>("schedule_message", {
    p_conversation_id: conversationId,
    p_body: body,
    p_effect: effect,
    p_send_at: sendAt.toISOString(),
    p_bubble: bubble,
  });
export const fetchScheduledMessages = (conversationId: string) =>
  rpc<ScheduledMessage[]>("get_scheduled_messages", { p_conversation_id: conversationId }).then((r) => r ?? []);
export const cancelScheduledMessage = (id: string) => rpc<void>("cancel_scheduled_message", { p_id: id });
// 062: a wrapped gift that arrives later.
export const scheduleGift = (conversationId: string, body: string, stamp: GiftStamp, sendAt: Date) =>
  rpc<string>("schedule_gift", { p_conversation_id: conversationId, p_body: body, p_stamp: stamp, p_send_at: sendAt.toISOString() });

// ---------- 058: voice notes, location, wrapped messages ----------
export type GiftStyle = "box" | "letter" | "capsule" | "secret" | "bouquet" | "cake";
export type GiftStamp = { style: GiftStyle; wrap: string; unlock_at?: string | null };
export type VoiceStamp = { duration_ms: number };
export type LocationStamp = { lat: number; lng: number; label?: string | null };

export const VOICE_TYPES: Record<string, string> = { "audio/mp4": "m4a", "audio/webm": "webm" };

export const sendChatExtra = (
  conversationId: string,
  kind: "voice" | "location" | "gift",
  stamp: VoiceStamp | LocationStamp | GiftStamp,
  extra: { mediaPath?: string; giftBody?: string } = {}
) =>
  rpc<ChatMessage>("send_chat_extra", {
    p_conversation_id: conversationId,
    p_kind: kind,
    p_media_path: extra.mediaPath ?? null,
    p_stamp: stamp,
    p_gift_body: extra.giftBody ?? null,
  });
export const openGift = (messageId: string) => rpc<string>("open_gift", { p_message_id: messageId });

export const setChatFavorite = (id: string, on: boolean) => rpc<void>("set_chat_favorite", { p_conversation_id: id, p_favorite: on });
export const setChatLocked = (id: string, on: boolean) => rpc<void>("set_chat_locked", { p_conversation_id: id, p_locked: on });
export const setChatReadReceipts = (id: string, on: boolean | null) =>
  rpc<void>("set_chat_read_receipts", { p_conversation_id: id, p_on: on });
export const setChatDisappearing = (id: string, seconds: number | null) =>
  rpc<void>("set_chat_disappearing", { p_conversation_id: id, p_seconds: seconds });
export const setMyChatSettings = (s: { readReceipts?: boolean; notificationsOn?: boolean }) =>
  rpc<void>("set_my_chat_settings", { p_read_receipts: s.readReceipts ?? null, p_notifications_on: s.notificationsOn ?? null });
export const hasChatPin = () => rpc<boolean>("has_chat_pin");
export const setChatPin = (oldPin: string, newPin: string) => rpc<void>("set_chat_pin", { p_old: oldPin, p_new: newPin });
export const checkChatPin = (pin: string) => rpc<boolean>("check_chat_pin", { p_pin: pin });
export const resetChatPin = () => rpc<void>("reset_chat_pin");

// Reactions in one chat, live (someone reacts, changes or removes one).
export function useLiveReactions(conversationId: string | undefined, onChange: () => void) {
  const channelId = useId();
  const cb = useRef(onChange);
  useEffect(() => {
    cb.current = onChange;
  }, [onChange]);
  useEffect(() => {
    if (!conversationId) return;
    const channel = supabase
      .channel(`reactions:${conversationId}:${channelId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "message_reactions", filter: `conversation_id=eq.${conversationId}` },
        () => cb.current()
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [conversationId, channelId]);
}

// Chats unlocked with the PIN / fingerprint during this app session.
export const unlockedChats = new Set<string>();

// 050: mute calls for one chat; my settings for one chat; blocked accounts.
export const setChatCallsMuted = (id: string, muted: boolean) =>
  rpc<void>("set_chat_calls_muted", { p_conversation_id: id, p_muted: muted });
export async function fetchMyChatPrefs(id: string) {
  const { data } = await supabase.from("chat_prefs").select("muted_until, pinned_at, calls_muted").eq("conversation_id", id).maybeSingle();
  return (data ?? null) as { muted_until: string | null; pinned_at: string | null; calls_muted: boolean } | null;
}
export const fetchBlockedChats = () =>
  rpc<{ id: string; other_id: string; title: string; username: string | null; avatar_path: string | null }[]>("get_blocked_chats").then(
    (r) => r ?? []
  );

export const setChatBlocked = (id: string, block: boolean) => rpc<void>("set_chat_blocked", { p_conversation_id: id, p_block: block });

// Delete for everyone: the database wipes the message and hands back the
// photo/video path, which we then delete from storage too.
export async function unsendChatMessage(id: string): Promise<void> {
  const path = await rpc<string | null>("unsend_chat_message", { p_message_id: id });
  if (path) await supabase.storage.from("chat-media").remove([path]);
}

// ---------- photos / videos / files ----------
// The file types chat accepts (the bucket refuses anything else too) and the
// file ending each one is saved with.
export const CHAT_FILE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "application/pdf": "pdf",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.ms-powerpoint": "ppt",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  "text/plain": "txt",
  "text/csv": "csv",
};

// Upload into {chat}/{me}/{random}.{ext}; storage rules only allow the two
// people in that chat, and only into their own subfolder. The random name
// means the real file name is never part of the link.
export async function uploadChatMedia(conversationId: string, me: string, uri: string, contentType: string): Promise<string> {
  const ext = CHAT_FILE_TYPES[contentType] ?? VOICE_TYPES[contentType];
  if (!ext) throw new Error("That kind of file can't be sent here.");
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

// A shared document: a fresh 60-second private link that downloads it under
// its real name (never cached, never public).
export async function chatFileLink(path: string, name: string): Promise<string> {
  const { data, error } = await supabase.storage.from("chat-media").createSignedUrl(path, 60, { download: name });
  if (error || !data) throw new Error("Couldn't open that file.");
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
// hiddenUnread: hidden chats with new messages (shown only as "Hidden chats · N new", never on the tab badge)
// version: goes up on every live chat change, so open chat lists reload their previews
type ChatContextValue = { unreadChats: number; requests: number; hiddenUnread: number; version: number; refreshBadge: () => void };
const ChatContext = createContext<ChatContextValue>({ unreadChats: 0, requests: 0, hiddenUnread: 0, version: 0, refreshBadge: () => {} });

export function ChatProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const [badge, setBadge] = useState({ unreadChats: 0, requests: 0, hiddenUnread: 0 });
  const [version, setVersion] = useState(0);

  const refreshBadge = useCallback(() => {
    if (!userId) return;
    supabase.rpc("get_chat_badge").then(({ data }) => {
      setVersion((v) => v + 1);
      const row = (data as { unread_chats: number; requests: number; hidden_unread?: number }[] | null)?.[0];
      setBadge({ unreadChats: row?.unread_chats ?? 0, requests: row?.requests ?? 0, hiddenUnread: row?.hidden_unread ?? 0 });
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

  const value = userId ? { ...badge, version, refreshBadge } : { unreadChats: 0, requests: 0, hiddenUnread: 0, version, refreshBadge };
  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat() {
  return useContext(ChatContext);
}

// "Search in chat" on the details page: remember which chat asked, go back,
// and that chat screen opens its search bar when it comes into view.
export const chatSearchRequests = new Set<string>();
