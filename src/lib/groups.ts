// Groups and polls (048). Every change goes through a checked database
// function; admins are checked there, not in the app.

import { randomUUID } from "expo-crypto";
import { useEffect, useId, useRef } from "react";

import { shrinkPhoto } from "@/lib/chat-media-prep";
import { readFileBytes } from "@/lib/read-file";
import { supabase } from "@/lib/supabase";

const rpc = async <T>(name: string, args?: Record<string, unknown>): Promise<T> => {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
};

// ---------- groups ----------
export type Member = {
  user_id: string;
  label: string; // name (public accounts) or @username
  username: string | null;
  avatar_path: string | null;
  role: "admin" | "member";
  joined_at: string;
  last_read_at: string | null; // null = read receipts off between you two
};

export const createGroup = (g: { name: string; description: string; usernames: string[]; onlyAdminsMessage: boolean }) =>
  rpc<string>("create_group", {
    p_name: g.name,
    p_description: g.description,
    p_usernames: g.usernames,
    p_only_admins_message: g.onlyAdminsMessage,
  });
export const addGroupMembers = (id: string, usernames: string[]) =>
  rpc<number>("add_group_members", { p_conversation_id: id, p_usernames: usernames });
export const removeGroupMember = (id: string, userId: string) =>
  rpc<void>("remove_group_member", { p_conversation_id: id, p_user: userId });
export const setGroupAdmin = (id: string, userId: string, admin: boolean) =>
  rpc<void>("set_group_admin", { p_conversation_id: id, p_user: userId, p_admin: admin });
export const leaveGroup = (id: string) => rpc<void>("leave_group", { p_conversation_id: id });
export const updateGroup = (id: string, g: { name?: string; description?: string; avatarPath?: string }) =>
  rpc<void>("update_group", {
    p_conversation_id: id,
    p_name: g.name ?? null,
    p_description: g.description ?? null,
    p_avatar_path: g.avatarPath ?? null,
  });
export const setGroupPermissions = (id: string, p: { onlyAdminsMessage?: boolean; onlyAdminsEdit?: boolean }) =>
  rpc<void>("set_group_permissions", {
    p_conversation_id: id,
    p_only_admins_message: p.onlyAdminsMessage ?? null,
    p_only_admins_edit: p.onlyAdminsEdit ?? null,
  });
export const groupInviteCode = (id: string, reset = false) => rpc<string>("group_invite_code", { p_conversation_id: id, p_reset: reset });
export const groupByInvite = (code: string) =>
  rpc<{ id: string; name: string; description: string | null; avatar_path: string | null; members: number; already_in: boolean }[]>(
    "group_by_invite",
    { p_code: code },
  ).then((r) => r?.[0] ?? null);
export const joinGroupByInvite = (code: string) => rpc<string>("join_group_by_invite", { p_code: code });
export const fetchMembers = (id: string) => rpc<Member[]>("get_chat_members", { p_conversation_id: id }).then((r) => r ?? []);

// Group photo: shrunk, uploaded into MY folder of the public "media" bucket
// (like profile photos); update_group checks that it's in my folder.
export async function uploadGroupPhoto(me: string, uri: string): Promise<string> {
  const photo = await shrinkPhoto(uri);
  const path = `${me}/groups/${randomUUID()}.jpg`;
  const { error } = await supabase.storage.from("media").upload(path, await readFileBytes(photo.uri), { contentType: "image/jpeg" });
  if (error) throw new Error(error.message);
  return path;
}

// The invite link people can open (website, or the app's lfg:// link).
const WEB_URL = process.env.EXPO_PUBLIC_WEB_URL ?? "https://lfg-turf.expo.app";
export const inviteLink = (code: string) => `${WEB_URL}/group-invite/${encodeURIComponent(code)}`;

// Members change (someone joined, left, became admin): live.
export function useLiveMembers(conversationId: string | undefined, onChange: () => void) {
  const channelId = useId();
  const cb = useRef(onChange);
  useEffect(() => {
    cb.current = onChange;
  }, [onChange]);
  useEffect(() => {
    if (!conversationId) return;
    const channel = supabase
      .channel(`members:${conversationId}:${channelId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "conversation_members", filter: `conversation_id=eq.${conversationId}` },
        () => cb.current(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [conversationId, channelId]);
}

// ---------- polls ----------
export type Poll = {
  id: string;
  question: string;
  multiple: boolean;
  anonymous: boolean; // 049: nobody sees who voted for what
  hide_results: boolean; // 049: counts hidden until you vote
  results_visible: boolean; // can I see the counts now?
  voters: number | null; // null = hidden
  options: { text: string; count: number | null; mine: boolean; who: string[] }[];
};

export const createPoll = (
  conversationId: string,
  p: { question: string; options: string[]; multiple: boolean; anonymous: boolean; hideResults: boolean }
) =>
  rpc<string>("create_poll", {
    p_conversation_id: conversationId,
    p_question: p.question,
    p_options: p.options,
    p_multiple: p.multiple,
    p_anonymous: p.anonymous,
    p_hide_results: p.hideResults,
  });
export const votePoll = (pollId: string, options: number[]) => rpc<void>("vote_poll", { p_poll_id: pollId, p_options: options });
export const fetchPoll = (pollId: string) => rpc<Poll | null>("get_poll", { p_poll_id: pollId });

export function useLivePoll(pollId: string | null, onChange: () => void) {
  const channelId = useId();
  const cb = useRef(onChange);
  useEffect(() => {
    cb.current = onChange;
  }, [onChange]);
  useEffect(() => {
    if (!pollId) return;
    const channel = supabase
      .channel(`poll:${pollId}:${channelId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "poll_votes", filter: `poll_id=eq.${pollId}` }, () => cb.current())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [pollId, channelId]);
}
