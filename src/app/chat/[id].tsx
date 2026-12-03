import { MaterialCommunityIcons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import { router, Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import Animated, { Easing, FadeIn, FadeInUp, LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar } from "@/components/avatar";
import { ChatBackground } from "@/components/chat/chat-backgrounds";
import { Composer } from "@/components/chat/composer";
import { DoodleLayer, DoodleSpace } from "@/components/chat/doodle-layer";
import { FavStar } from "@/components/chat/fav-star";
import { MessageEffectOverlay } from "@/components/chat/message-effect";
import { useMediaUrl } from "@/components/chat/media";
import { MessageActions } from "@/components/chat/message-actions";
import { ChatLockGate } from "@/components/chat/chat-lock";
import { MessageBubble, messageSnippet } from "@/components/chat/message-bubble";
import { bubbleThemeFor } from "@/components/chat/style-backgrounds";
import { SwipeToReply } from "@/components/chat/swipe-to-reply";
import { MoreMenu } from "@/components/more-menu";
import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, noFocusRing, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { useCalls, type CallKind } from "@/lib/calls";
import { fetchMembers, useLiveMembers, type Member } from "@/lib/groups";
import {
  chatSearchRequests,
  clearChatForMe,
  fetchReactions,
  pinMessage,
  reactMessage,
  unlockedChats,
  useLiveReactions,
  type Reaction,
  editChatMessage,
  fetchChatHeader,
  fetchChatMessages,
  fetchChatMessagesSince,
  fetchPlayedTogether,
  hideChatMessage,
  markChatRead,
  respondChatRequest,
  searchChatMessages,
  sendChatMessage,
  setChatBlocked,
  unsendChatMessage,
  useChat,
  useLiveConversation,
  useLiveMessages,
  type ChatHeader,
  type ChatMessage,
  type OutgoingMessage,
  type MessageEffect,
} from "@/lib/chat";
import { formatClock, formatDay, formatShortStart } from "@/lib/time";

type Row = { kind: "day"; key: string; label: string } | { kind: "msg"; key: string; msg: ChatMessage; mine: boolean; seen: boolean };
type Hit = { id: string; sender_id: string; body: string; created_at: string };
type Together = { games: number; last_turf: string | null; next_at: string | null; next_turf: string | null };

const IST = 5.5 * 3600 * 1000;
const dayKey = (iso: string) => new Date(new Date(iso).getTime() + IST).toISOString().slice(0, 10);

// One chat with one person: live, no phone numbers anywhere.

// Message effects already played on this phone (so each plays once).
const playedEffects = new Set<string>();
export default function ChatScreen() {
  // resume: back from a camera that Android closed the app for (finish sending it)
  const { id, resume } = useLocalSearchParams<{ id: string; resume?: "photo" | "video" | "snap" }>();
  const { session } = useAuth();
  const me = session?.user.id ?? "";
  const { refreshBadge } = useChat();
  const headerHeight = useHeaderHeight();

  // Phones with on-screen buttons draw the app behind them: keep the input
  // above that bar, except while the keyboard (which covers it) is open.
  const insets = useSafeAreaInsets();
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setKeyboardOpen(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const bottomSpace = keyboardOpen ? 0 : insets.bottom;

  const [header, setHeader] = useState<ChatHeader | null | undefined>(undefined);
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [together, setTogether] = useState<Together | null>(null);
  const [selected, setSelected] = useState<ChatMessage | null>(null); // long-pressed
  const { height: windowHeight } = useWindowDimensions();
  const [doodling, setDoodling] = useState(false); // drawing over the chat
  const [doodleSpace, setDoodleSpace] = useState(0); // blank room under the messages while drawing
  const startDoodle = () => {
    list.current?.scrollToOffset({ offset: 0, animated: true }); // back to the newest messages
    setDoodleSpace(Math.round(windowHeight * 0.35));
    setDoodling(true);
  };
  const endDoodle = () => {
    setDoodling(false);
    setDoodleSpace(0);
  };
  const [playing, setPlaying] = useState<{ id: string; effect: MessageEffect } | null>(null); // a message effect on screen
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date().getTime());
  const tempId = useRef(0);
  const list = useRef<FlatList<Row>>(null);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[] | null>(null); // null = not searched yet
  const [highlight, setHighlight] = useState<string | null>(null); // the message we jumped to
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [members, setMembers] = useState<Member[]>([]); // groups: names on messages + "Seen by"
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null); // swiped / "Reply"
  const [pinIndex, setPinIndex] = useState(0); // which pinned message the bar shows
  const [unlocked, setUnlocked] = useState(false); // a locked chat asks every time it's opened
  const bgPhoto = useMediaUrl(header?.bg_path ?? null);
  // a style background (e.g. "acid:s2") gives the bubbles its colours; a photo keeps the normal ones
  const bubble = header?.bg_path ? null : bubbleThemeFor(header?.bg_key);
  const bar = bubble?.bar ?? null; // the theme's top bar + message bar colours
  const barFg = bar?.fg ?? colors.text;
  const { startCall } = useCalls();

  async function call(kind: CallKind) {
    setError(null);
    try {
      await startCall(id, kind);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't start the call.");
    }
  }

  // A clock for Pitch Report countdowns (and when they disappear).
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date().getTime()), 30000);
    return () => clearInterval(timer);
  }, []);

  const loadHeader = useCallback(() => {
    fetchChatHeader(id)
      .then(setHeader)
      .catch(() => setHeader(null));
  }, [id]);

  const markRead = useCallback(() => {
    markChatRead(id).then(refreshBadge);
  }, [id, refreshBadge]);

  useEffect(() => {
    loadHeader();
    fetchPlayedTogether(id)
      .then(setTogether)
      .catch(() => setTogether(null));
    fetchChatMessages(id)
      .then((rows) => {
        setMessages(rows);
        markRead();
        // opened the chat: play the newest effect someone sent in the last 10 minutes (once)
        const fresh = rows.filter(
          (r) => r.effect && r.sender_id !== me && !playedEffects.has(r.id) && Date.now() - new Date(r.created_at).getTime() < 600000
        );
        rows.forEach((r) => r.effect && playedEffects.add(r.id));
        const last = fresh[fresh.length - 1];
        if (last?.effect) setPlaying({ id: last.id, effect: last.effect });
      })
      .catch((e: Error) => setError(e.message));
  }, [id, loadHeader, markRead, me]);

  // A message with an effect arrived (the effect comes with the message or a
  // moment later as an update): play it once.
  const maybePlay = (m: ChatMessage) => {
    if (m.effect && m.sender_id !== me && !playedEffects.has(m.id)) {
      playedEffects.add(m.id);
      setPlaying({ id: m.id, effect: m.effect });
    }
  };
  useLiveMessages(
    id,
    (m) => {
      setMessages((list) => (list && !list.some((x) => x.id === m.id) ? [...list, m] : list));
      if (m.sender_id !== me) markRead();
      maybePlay(m);
    },
    (m) => {
      setMessages((list) => list?.map((x) => (x.id === m.id ? { ...x, ...m } : x)) ?? list);
      maybePlay(m);
    }
  );
  useLiveConversation(id, loadHeader); // they read it ("Seen"), accepted, blocked, new background...

  // Locked chats: unlocking lasts while you're in this chat (its details page
  // too). Leaving the chat, or the app going to the background, locks it again.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        unlockedChats.delete(id);
        setUnlocked(false);
      }
    });
    return () => {
      sub.remove();
      unlockedChats.delete(id);
    };
  }, [id]);

  // Groups: the members (names, admins, read markers), live.
  const isGroup = !!header?.is_group;
  const loadMembers = useCallback(() => {
    fetchMembers(id)
      .then(setMembers)
      .catch(() => setMembers([]));
  }, [id]);
  useEffect(() => {
    if (isGroup) loadMembers();
  }, [isGroup, loadMembers]);
  useLiveMembers(isGroup ? id : undefined, loadMembers);
  const memberName = useMemo(() => new Map(members.map((m) => [m.user_id, m.label])), [members]);

  // Emoji reactions, live.
  const loadReactions = useCallback(() => {
    fetchReactions(id).then(setReactions);
  }, [id]);
  useEffect(loadReactions, [loadReactions]);
  useLiveReactions(id, loadReactions);

  // Back from the details page: refresh, and open search if "Search" was tapped there.
  useFocusEffect(
    useCallback(() => {
      loadHeader();
      if (chatSearchRequests.delete(id)) setSearching(true);
    }, [id, loadHeader])
  );

  // Search as you type (a short pause first, so we don't ask on every letter).
  useEffect(() => {
    const q = query.trim();
    if (!searching || q.length < 2) return;
    const timer = setTimeout(() => {
      searchChatMessages(id, q)
        .then(setHits)
        .catch(() => setHits([]));
    }, 300);
    return () => clearTimeout(timer);
  }, [id, query, searching]);

  function closeSearch() {
    setSearching(false);
    setQuery("");
    setHits(null);
  }

  async function send(original: OutgoingMessage) {
    setError(null);
    const out = replyTo ? { ...original, reply_to: replyTo.id } : original;
    setReplyTo(null);
    const temp: ChatMessage | null =
      out.kind === "text"
        ? {
            id: `temp-${++tempId.current}`,
            conversation_id: id,
            sender_id: me,
            kind: "text",
            body: out.body ?? "",
            media_path: null,
            gif_url: null,
            sticker: null,
            drawing: null,
            booking_code: null,
            tournament_id: null,
            huddle_id: null,
            expires_at: null,
            stamp: null,
            width: null,
            height: null,
            saved_by: null,
            saved_at: null,
            reply_to: out.reply_to ?? null,
            pinned_at: null,
            pinned_by: null,
            disappears_at: null,
            poll_id: null,
            edited_at: null,
            deleted_at: null,
            created_at: new Date().toISOString(),
            pending: true,
          }
        : null;
    if (temp) setMessages((list) => [...(list ?? []), temp]);
    try {
      const saved = await sendChatMessage(id, out);
      setMessages((list) => {
        const rest = (list ?? []).filter((x) => x.id !== temp?.id);
        return rest.some((x) => x.id === saved.id) ? rest : [...rest, saved];
      });
      loadHeader();
    } catch (e) {
      if (temp) setMessages((list) => (list ?? []).filter((x) => x.id !== temp.id));
      throw e;
    }
  }

  async function saveEdit(m: ChatMessage, body: string) {
    const saved = await editChatMessage(m.id, body);
    setMessages((list) => list?.map((x) => (x.id === saved.id ? { ...x, ...saved } : x)) ?? list);
    setEditing(null);
  }

  // Newest at the bottom: an inverted list with day dividers.
  const isGroupChat = !!header?.is_group;
  const otherReadAt = header?.other_read_at ?? null;
  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    let last = "";
    const today = dayKey(new Date(now).toISOString());
    const yesterday = dayKey(new Date(now - 86400000).toISOString());
    const list = messages ?? [];
    // "Seen" under my latest message that they've read.
    const readAt = otherReadAt ? new Date(otherReadAt).getTime() : 0;
    const lastMine = [...list].reverse().find((m) => m.sender_id === me && !m.pending);
    // groups: everyone else's read markers (only people who allow receipts)
    const groupReads = isGroupChat ? members.filter((x) => x.user_id !== me && x.last_read_at).map((x) => x.last_read_at as string) : null;
    for (const m of list) {
      const d = dayKey(m.created_at);
      if (d !== last) {
        out.push({ kind: "day", key: `day-${d}`, label: d === today ? "Today" : d === yesterday ? "Yesterday" : formatDay(m.created_at) });
        last = d;
      }
      const seen =
        !!lastMine &&
        m.id === lastMine.id &&
        (groupReads ? groupReads.some((t) => t >= m.created_at) : readAt >= new Date(m.created_at).getTime());
      out.push({ kind: "msg", key: m.id, msg: m, mine: m.sender_id === me, seen });
    }
    return out.reverse();
  }, [messages, me, now, otherReadAt, isGroupChat, members]);

  // Jump to a search result: load older messages if needed, scroll there,
  // and light it up for a moment.
  async function jumpTo(hit: Hit) {
    closeSearch();
    Keyboard.dismiss();
    if (!messages?.some((m) => m.id === hit.id)) {
      const older = await fetchChatMessagesSince(id, hit.created_at).catch(() => []);
      setMessages((cur) => {
        const known = new Set((cur ?? []).map((m) => m.id));
        return [...older.filter((m) => !known.has(m.id)), ...(cur ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at));
      });
    }
    setHighlight(hit.id);
    setTimeout(() => setHighlight((h) => (h === hit.id ? null : h)), 2600);
  }

  // Scroll once the highlighted message is in the list.
  const highlightIndex = highlight ? rows.findIndex((r) => r.key === highlight) : -1;
  useEffect(() => {
    if (highlightIndex < 0) return;
    const t = setTimeout(() => list.current?.scrollToIndex({ index: highlightIndex, viewPosition: 0.5, animated: true }), 120);
    return () => clearTimeout(t);
  }, [highlightIndex]);

  // Reactions grouped per message: [{ emoji, count, mine }].
  const reactionsByMessage = useMemo(() => {
    const map = new Map<string, { emoji: string; count: number; mine: boolean }[]>();
    for (const r of reactions) {
      const list = map.get(r.message_id) ?? [];
      const found = list.find((x) => x.emoji === r.emoji);
      if (found) {
        found.count++;
        found.mine ||= r.user_id === me;
      } else list.push({ emoji: r.emoji, count: 1, mine: r.user_id === me });
      map.set(r.message_id, list);
    }
    return map;
  }, [reactions, me]);
  const myReactionOn = (messageId: string) => reactions.find((r) => r.message_id === messageId && r.user_id === me)?.emoji ?? null;

  async function react(m: ChatMessage, emoji: string | null) {
    await reactMessage(m.id, emoji);
    loadReactions();
  }

  // Who wrote a message, for reply quotes.
  const whoWrote = (m: ChatMessage) => (m.sender_id === me ? "You" : (memberName.get(m.sender_id) ?? header?.title ?? "Them"));
  const byId = useMemo(() => new Map((messages ?? []).map((m) => [m.id, m])), [messages]);

  // Pinned messages, newest pin first; the bar cycles through them.
  const pinned = useMemo(
    () => (messages ?? []).filter((m) => m.pinned_at && !m.deleted_at).sort((a, b) => (b.pinned_at ?? "").localeCompare(a.pinned_at ?? "")),
    [messages]
  );
  const shownPin = pinned.length ? pinned[pinIndex % pinned.length] : null;

  // A locked chat not yet opened with the PIN: show nothing of its messages.
  const lockedNow = !!header?.locked && !unlocked;
  const blocked = header?.blocked_by_me || header?.blocked_me;
  const waiting = header?.status === "request" && header.i_started;

  // Tap the name: the chat's details page (View profile, nickname, background...).
  const openDetails = () => router.push({ pathname: "/chat-info/[id]", params: { id } });
  // Under the name: @username (players) or what kind of chat it is.
  const headerSub = header
    ? header.is_group
      ? `Group · ${header.member_count} members`
      : header.other_username && header.title !== `@${header.other_username}`
        ? `@${header.other_username}`
        : header.turf_name
          ? `Turf chat · ${header.turf_name}`
          : header.other_kind === "owner"
            ? "Turf owner"
            : "Player"
    : "";

  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding" keyboardVerticalOffset={headerHeight}>
      {/* light theme bars need dark status bar icons */}
      {bar ? <StatusBar style={bar.light ? "dark" : "light"} /> : null}
      <Stack.Screen
        options={{
          ...(bar ? { headerStyle: { backgroundColor: bar.bg }, headerTintColor: bar.fg, headerShadowVisible: false } : {}),
          headerTitle: () =>
            header ? (
              <Pressable onPress={openDetails} style={styles.headerTitle} accessibilityLabel="Chat details">
                {/* a favourite gets a thin ring in the theme's colour around the photo */}
                <View style={header.favorite ? [styles.favRing, bar && { borderColor: bar.accent }] : null}>
                  <Avatar path={header.avatar_path} name={header.title.replace(/^@/, "")} size={32} />
                </View>
                <View>
                  <View style={styles.nameRow}>
                    <Text style={[styles.headerName, { color: barFg }]} numberOfLines={1}>
                      {header.title}
                    </Text>
                    {header.favorite ? <FavStar size={15} /> : null}
                  </View>
                  <Text style={[styles.headerSub, bar && { color: bar.muted }]} numberOfLines={1}>
                    {headerSub}
                  </Text>
                </View>
              </Pressable>
            ) : (
              <Text style={styles.headerName}>Chat</Text>
            ),
          headerRight: () =>
            header ? (
              <View style={styles.menu}>
                {!header.is_group && header.status === "active" && !header.blocked_by_me && !header.blocked_me ? (
                  <>
                    <Pressable onPress={() => call("voice")} hitSlop={8} accessibilityLabel="Voice call">
                      <MaterialCommunityIcons name="phone-outline" size={23} color={barFg} />
                    </Pressable>
                    <Pressable onPress={() => call("video")} hitSlop={8} accessibilityLabel="Video call">
                      <MaterialCommunityIcons name="video-outline" size={26} color={barFg} />
                    </Pressable>
                  </>
                ) : null}
                <Pressable
                  onPress={() => (searching ? closeSearch() : setSearching(true))}
                  hitSlop={10}
                  accessibilityLabel="Search in chat"
                >
                  <MaterialCommunityIcons name={searching ? "close" : "magnify"} size={24} color={barFg} />
                </Pressable>
                <MoreMenu
                  color={barFg}
                  items={[
                    {
                      label: "Delete chat",
                      icon: "delete-outline",
                      confirm: "Delete this chat for you? The other person keeps their copy.",
                      onPress: async () => {
                        await clearChatForMe(id);
                        refreshBadge();
                        router.back();
                      },
                    },
                    header.blocked_by_me
                      ? {
                          label: "Unblock",
                          icon: "account-check-outline",
                          confirm: `Unblock ${header.title}? You'll be able to message each other again.`,
                          confirmLabel: "Unblock",
                          onPress: async () => {
                            await setChatBlocked(id, false);
                            loadHeader();
                          },
                        }
                      : {
                          label: "Block",
                          icon: "account-cancel-outline",
                          confirm: `Block ${header.title}? They won't be able to message you.`,
                          confirmLabel: "Block",
                          onPress: async () => {
                            await setChatBlocked(id, true);
                            loadHeader();
                          },
                        },
                  ]}
                />
              </View>
            ) : null,
        }}
      />

      {/* the shared background, behind everything */}
      {header ? <ChatBackground bgKey={header.bg_key} photoUrl={bgPhoto} /> : null}

      {searching && !lockedNow ? (
        <Animated.View entering={FadeInUp.duration(200)} style={styles.searchBar}>
          <MaterialCommunityIcons name="magnify" size={18} color={colors.textMuted} />
          <TextInput
            value={query}
            onChangeText={(t) => {
              setQuery(t);
              if (t.trim().length < 2) setHits(null);
            }}
            placeholder="Search messages in this chat"
            placeholderTextColor={colors.textMuted}
            autoFocus
            style={[styles.searchInput, noFocusRing]}
          />
          {hits ? <Text style={styles.searchCount}>{hits.length === 50 ? "50+" : hits.length}</Text> : null}
        </Animated.View>
      ) : null}
      {searching && hits && !lockedNow ? (
        <Animated.View entering={FadeIn.duration(150)} style={styles.results}>
          <FlatList
            data={hits}
            keyExtractor={(h) => h.id}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<Text style={styles.noHits}>No messages with &quot;{query.trim()}&quot;</Text>}
            renderItem={({ item }) => (
              <Pressable style={styles.hit} onPress={() => jumpTo(item)}>
                <Text style={styles.hitWho}>
                  {item.sender_id === me ? "You" : (header?.title ?? "Them")} · {formatDay(item.created_at)} {formatClock(item.created_at)}
                </Text>
                <Highlighted text={item.body} query={query.trim()} />
              </Pressable>
            )}
          />
        </Animated.View>
      ) : null}

      {together && (together.games > 0 || together.next_at) ? (
        <Animated.View entering={FadeIn.duration(300)} style={styles.together}>
          <MaterialCommunityIcons name="handshake-outline" size={16} color={colors.accent} />
          <Text style={styles.togetherText} numberOfLines={1}>
            {together.games > 0 ? `${together.games} ${together.games === 1 ? "game" : "games"} together` : "Your first game together"}
            {together.last_turf ? ` · last at ${together.last_turf}` : ""}
            {together.next_at ? ` · next ${formatShortStart(together.next_at)}` : ""}
          </Text>
        </Animated.View>
      ) : null}

      {shownPin && !lockedNow ? (
        <Pressable
          style={styles.pinBar}
          onPress={() => {
            jumpTo({ id: shownPin.id, sender_id: shownPin.sender_id, body: "", created_at: shownPin.created_at });
            setPinIndex((i) => i + 1); // next tap shows the next pin
          }}
        >
          <MaterialCommunityIcons name="pin" size={18} color={colors.accent} />
          <View style={styles.flex1}>
            <Text style={styles.pinLabel}>
              {pinned.length > 1 ? `Pinned ${(pinIndex % pinned.length) + 1}/${pinned.length}` : "Pinned"}
            </Text>
            <Text style={styles.pinText} numberOfLines={1}>
              {messageSnippet(shownPin)}
            </Text>
          </View>
        </Pressable>
      ) : null}
      {header?.disappear_seconds ? (
        <Text style={styles.disappearNote}>
          ⏱ Disappearing messages:{" "}
          {header.disappear_seconds === 86400 ? "24 hours" : header.disappear_seconds === 604800 ? "7 days" : "90 days"}
        </Text>
      ) : null}

      {header?.locked && !unlocked ? (
        <ChatLockGate
          title={header.title}
          onUnlocked={() => {
            unlockedChats.add(id);
            setUnlocked(true);
          }}
        />
      ) : !messages || header === undefined ? (
        <View style={styles.centre}>{error ? <Text style={styles.error}>{error}</Text> : <ActivityIndicator color={colors.accent} />}</View>
      ) : !header ? (
        <View style={styles.centre}>
          <Text style={styles.error}>This chat isn&apos;t available.</Text>
        </View>
      ) : (
        <View style={styles.listBox}>
          <FlatList
            ref={list}
            inverted
            scrollEnabled={!doodling} // drawing: the chat stays still under your finger
            // (inverted: the header sits at the BOTTOM) empty room to draw in, pushing the messages up
            ListHeaderComponent={<DoodleSpace height={doodleSpace} />}
            data={rows}
            onScrollToIndexFailed={(info) => {
              // rows have different heights: get close first, then aim again
              list.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false });
              setTimeout(() => list.current?.scrollToIndex({ index: info.index, viewPosition: 0.5, animated: true }), 150);
            }}
            keyExtractor={(r) => r.key}
            contentContainerStyle={styles.list}
            ListFooterComponent={
              // (inverted: the footer shows at the TOP)
              <View style={styles.privacy}>
                <MaterialCommunityIcons name="shield-lock-outline" size={14} color={colors.textMuted} />
                <Text style={styles.privacyText}>Chats never show phone numbers or emails.</Text>
              </View>
            }
            renderItem={({ item }) =>
              item.kind === "day" ? (
                <Text style={[styles.day, bubble && { backgroundColor: bubble.theirs.bg, color: bubble.theirs.text }]}>{item.label}</Text>
              ) : (
                <Animated.View
                  entering={FadeInUp.duration(220).easing(Easing.out(Easing.cubic))}
                  layout={LinearTransition.duration(200)}
                  style={item.key === highlight && styles.highlight}
                >
                  <SwipeToReply
                    enabled={!doodling && !item.msg.deleted_at && item.msg.kind !== "event" && !item.msg.pending}
                    onReply={() => setReplyTo(item.msg)}
                  >
                    <MessageBubble
                      m={item.msg}
                      mine={item.mine}
                      me={me}
                      otherName={header?.title ?? "them"}
                      now={now}
                      onLongPress={doodling ? () => undefined : setSelected}
                      bubble={bubble}
                      onReplayEffect={(m) => m.effect && setPlaying({ id: m.id, effect: m.effect })}
                      senderName={
                        isGroup && !item.mine && item.msg.kind !== "event" ? (memberName.get(item.msg.sender_id) ?? "Member") : null
                      }
                      reply={
                        item.msg.reply_to
                          ? (() => {
                              const r = byId.get(item.msg.reply_to);
                              return r ? { who: whoWrote(r), text: messageSnippet(r) } : { who: "Reply", text: "Original message" };
                            })()
                          : null
                      }
                      onJumpToReply={() => {
                        const r = item.msg.reply_to ? byId.get(item.msg.reply_to) : null;
                        if (r) jumpTo({ id: r.id, sender_id: r.sender_id, body: "", created_at: r.created_at });
                      }}
                      reactions={reactionsByMessage.get(item.msg.id)}
                      onTapReaction={(emoji) => react(item.msg, myReactionOn(item.msg.id) === emoji ? null : emoji)}
                    />
                  </SwipeToReply>
                  {item.seen ? <Text style={[styles.seen, bar && { color: bar.fg }]}>Seen</Text> : null}
                </Animated.View>
              )
            }
          />
          {/* the shared drawing layer over the messages (live for both people) */}
          {!blocked ? (
            <DoodleLayer
              conversationId={id}
              me={me}
              drawing={doodling}
              onStartDrawing={startDoodle}
              onDone={endDoodle}
              onMoreSpace={() => setDoodleSpace((h) => Math.min(h + Math.round(windowHeight * 0.25), windowHeight * 2))}
            />
          ) : null}
        </View>
      )}

      {error && messages ? (
        <Animated.View entering={FadeInUp.duration(220)} style={styles.callError}>
          <MaterialCommunityIcons name="phone-alert-outline" size={22} color={colors.danger} />
          <Text style={styles.callErrorText}>{error}</Text>
          <Pressable onPress={() => setError(null)} hitSlop={10} accessibilityLabel="Close">
            <MaterialCommunityIcons name="close" size={20} color={colors.textMuted} />
          </Pressable>
        </Animated.View>
      ) : null}

      {/* A request sent to me: accept, delete or block before replying. */}
      {header?.is_request ? (
        <Animated.View entering={FadeIn.duration(250)} style={[styles.request, { paddingBottom: spacing.md + bottomSpace }]}>
          <Text style={styles.requestTitle}>{header.title} wants to message you</Text>
          <Text style={styles.requestText}>They can&apos;t see that you&apos;ve read this until you accept. Replying also accepts.</Text>
          <View style={styles.requestRow}>
            <PressableScale style={styles.reqGhost} onPress={() => setChatBlocked(id, true).then(() => router.back())}>
              <Text style={styles.reqDanger}>Block</Text>
            </PressableScale>
            <PressableScale
              style={styles.reqGhost}
              onPress={() =>
                respondChatRequest(id, false).then(() => {
                  refreshBadge();
                  router.back();
                })
              }
            >
              <Text style={styles.reqDanger}>Delete</Text>
            </PressableScale>
            <PressableScale
              style={styles.reqAccept}
              onPress={() =>
                respondChatRequest(id, true).then(() => {
                  refreshBadge();
                  loadHeader();
                })
              }
            >
              <Text style={styles.reqAcceptText}>Accept</Text>
            </PressableScale>
          </View>
        </Animated.View>
      ) : blocked ? (
        <View style={[styles.blockedBar, { paddingBottom: spacing.lg + bottomSpace }]}>
          <Text style={styles.blockedText}>
            {header?.blocked_by_me ? "You blocked this account. Unblock it from ⋯ to chat." : "You can't message this account."}
          </Text>
        </View>
      ) : header?.is_group && header.only_admins_message && !header.i_am_admin ? (
        <View style={[styles.blockedBar, { paddingBottom: spacing.lg + bottomSpace }]}>
          <Text style={styles.blockedText}>Only admins can send messages in this group.</Text>
        </View>
      ) : header && (!header.locked || unlocked) ? (
        <>
          {waiting ? <Text style={styles.waiting}>Sent as a message request. They&apos;ll see it in Requests.</Text> : null}
          <Composer
            conversationId={id}
            me={me}
            editing={editing}
            onCancelEdit={() => setEditing(null)}
            onSaveEdit={saveEdit}
            onSend={send}
            bottomSpace={bottomSpace}
            resume={resume}
            replying={replyTo ? { who: whoWrote(replyTo), text: messageSnippet(replyTo) } : null}
            onCancelReply={() => setReplyTo(null)}
            look={bar}
            onDraw={startDoodle}
            onEffectSent={(mid, effect) => {
              playedEffects.add(mid);
              setPlaying({ id: mid, effect });
            }}
          />
        </>
      ) : null}

      <MessageActions
        message={selected}
        mine={selected?.sender_id === me}
        now={now}
        onClose={() => setSelected(null)}
        onEdit={setEditing}
        onDeleteForMe={async (m) => {
          await hideChatMessage(m.id);
          setMessages((list) => list?.filter((x) => x.id !== m.id) ?? list);
        }}
        onDeleteForEveryone={async (m) => {
          await unsendChatMessage(m.id);
          setMessages((list) => list?.map((x) => (x.id === m.id ? { ...x, deleted_at: new Date().toISOString() } : x)) ?? list);
          loadHeader();
        }}
        myReaction={selected ? myReactionOn(selected.id) : null}
        info={
          selected
            ? {
                seen:
                  selected.sender_id !== me
                    ? "theirs"
                    : isGroup
                      ? "group"
                      : !header?.receipts_shown
                        ? "off"
                        : header.other_read_at && header.other_read_at >= selected.created_at
                          ? "seen"
                          : "sent",
                seenBy: members
                  .filter((m) => m.user_id !== me && m.last_read_at && m.last_read_at >= selected.created_at)
                  .map((m) => m.label),
                reactions: reactions
                  .filter((r) => r.message_id === selected.id)
                  .map((r) => ({ emoji: r.emoji, who: r.user_id === me ? "You" : (memberName.get(r.user_id) ?? header?.title ?? "Them") })),
              }
            : null
        }
        onReact={react}
        onReply={setReplyTo}
        onPin={async (m, pin) => {
          await pinMessage(m.id, pin);
          setMessages((list) => list?.map((x) => (x.id === m.id ? { ...x, pinned_at: pin ? new Date().toISOString() : null } : x)) ?? list);
        }}
      />
      {/* a message effect playing over everything (taps go through) */}
      {playing ? <MessageEffectOverlay key={playing.id} effect={playing.effect} seed={playing.id} onDone={() => setPlaying(null)} /> : null}
    </KeyboardAvoidingView>
  );
}

// A search result with the searched words in the accent colour.
function Highlighted({ text, query }: { text: string; query: string }) {
  const at = text.toLowerCase().indexOf(query.toLowerCase());
  if (!query || at < 0) {
    return (
      <Text style={styles.hitText} numberOfLines={2}>
        {text}
      </Text>
    );
  }
  // show a little before the match so it's visible in two lines
  const start = Math.max(0, at - 30);
  return (
    <Text style={styles.hitText} numberOfLines={2}>
      {start > 0 ? "…" : ""}
      {text.slice(start, at)}
      <Text style={styles.hitMatch}>{text.slice(at, at + query.length)}</Text>
      {text.slice(at + query.length)}
    </Text>
  );
}

const styles = StyleSheet.create({
  flex1: {
    flex: 1,
  },
  pinBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.card,
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
  },
  pinLabel: {
    color: colors.accent,
    fontSize: 11,
    fontWeight: "900",
  },
  pinText: {
    color: colors.text,
    fontSize: fontSize.sm,
  },
  disappearNote: {
    alignSelf: "center",
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "700",
    marginTop: 6,
  },
  callError: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    margin: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.dangerSurface,
    borderColor: colors.danger,
    borderWidth: 1,
  },
  callErrorText: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "700",
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    margin: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    borderColor: colors.accent,
    borderWidth: 1.5,
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.md,
    paddingVertical: spacing.sm,
  },
  searchCount: {
    color: colors.accent,
    fontWeight: "900",
    fontSize: fontSize.sm,
  },
  results: {
    maxHeight: 300,
    marginHorizontal: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    overflow: "hidden",
  },
  hit: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    gap: 2,
  },
  hitWho: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "800",
  },
  hitText: {
    color: colors.text,
    fontSize: fontSize.sm,
  },
  hitMatch: {
    color: colors.accent,
    fontWeight: "900",
  },
  noHits: {
    color: colors.textMuted,
    padding: spacing.md,
    textAlign: "center",
  },
  highlight: {
    borderRadius: radius.lg,
    backgroundColor: colors.accentSurface,
    borderColor: colors.accent,
    borderWidth: 1.5,
    padding: 4,
  },
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  centre: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  listBox: {
    flex: 1,
  },
  headerTitle: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    maxWidth: 230,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    maxWidth: 180,
  },
  favRing: {
    borderRadius: 20,
    borderWidth: 2,
    borderColor: colors.accent,
    padding: 1.5,
  },
  headerName: {
    flexShrink: 1,
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "900",
  },
  headerSub: {
    color: colors.textMuted,
    fontSize: 11,
  },
  menu: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingRight: spacing.md,
  },
  together: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.accentSurface,
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
  },
  togetherText: {
    flex: 1,
    color: colors.text,
    fontSize: 12,
    fontWeight: "700",
  },
  list: {
    padding: spacing.md,
    gap: 8,
  },
  privacy: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingVertical: spacing.md,
  },
  privacyText: {
    color: colors.textMuted,
    fontSize: 11,
  },
  day: {
    alignSelf: "center",
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1,
    backgroundColor: colors.card,
    borderRadius: radius.pill,
    paddingVertical: 3,
    paddingHorizontal: spacing.md,
    marginVertical: spacing.sm,
    overflow: "hidden",
  },
  seen: {
    alignSelf: "flex-end",
    color: colors.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.md,
    textAlign: "center",
    padding: spacing.lg,
  },
  request: {
    borderTopColor: colors.border,
    borderTopWidth: 1,
    padding: spacing.md,
    gap: spacing.xs,
    backgroundColor: colors.card,
  },
  requestTitle: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "900",
    textAlign: "center",
  },
  requestText: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    textAlign: "center",
  },
  requestRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  reqGhost: {
    flex: 1,
    alignItems: "center",
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderColor: colors.border,
    borderWidth: 1,
  },
  reqDanger: {
    color: colors.danger,
    fontWeight: "800",
  },
  reqAccept: {
    flex: 1,
    alignItems: "center",
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
  },
  reqAcceptText: {
    color: colors.onAccent,
    fontWeight: "900",
  },
  blockedBar: {
    borderTopColor: colors.border,
    borderTopWidth: 1,
    padding: spacing.lg,
    alignItems: "center",
  },
  blockedText: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    textAlign: "center",
  },
  waiting: {
    color: colors.textMuted,
    fontSize: 11,
    textAlign: "center",
    paddingVertical: 4,
  },
});
