import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Keyboard, KeyboardAvoidingView, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, { Easing, FadeIn, FadeInUp, LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar } from "@/components/avatar";
import { ChatBackground } from "@/components/chat/chat-backgrounds";
import { Composer } from "@/components/chat/composer";
import { useMediaUrl } from "@/components/chat/media";
import { MessageActions } from "@/components/chat/message-actions";
import { MessageBubble } from "@/components/chat/message-bubble";
import { MoreMenu } from "@/components/more-menu";
import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, noFocusRing, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { useCalls, type CallKind } from "@/lib/calls";
import {
  chatSearchRequests,
  clearChatForMe,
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
} from "@/lib/chat";
import { formatClock, formatDay, formatShortStart } from "@/lib/time";

type Row = { kind: "day"; key: string; label: string } | { kind: "msg"; key: string; msg: ChatMessage; mine: boolean; seen: boolean };
type Hit = { id: string; sender_id: string; body: string; created_at: string };
type Together = { games: number; last_turf: string | null; next_at: string | null; next_turf: string | null };

const IST = 5.5 * 3600 * 1000;
const dayKey = (iso: string) => new Date(new Date(iso).getTime() + IST).toISOString().slice(0, 10);

// One chat with one person: live, no phone numbers anywhere.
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
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date().getTime());
  const tempId = useRef(0);
  const list = useRef<FlatList<Row>>(null);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[] | null>(null); // null = not searched yet
  const [highlight, setHighlight] = useState<string | null>(null); // the message we jumped to
  const bgPhoto = useMediaUrl(header?.bg_path ?? null);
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
      })
      .catch((e: Error) => setError(e.message));
  }, [id, loadHeader, markRead]);

  useLiveMessages(
    id,
    (m) => {
      setMessages((list) => (list && !list.some((x) => x.id === m.id) ? [...list, m] : list));
      if (m.sender_id !== me) markRead();
    },
    (m) => setMessages((list) => list?.map((x) => (x.id === m.id ? { ...x, ...m } : x)) ?? list)
  );
  useLiveConversation(id, loadHeader); // they read it ("Seen"), accepted, blocked, new background...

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

  async function send(out: OutgoingMessage) {
    setError(null);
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
    for (const m of list) {
      const d = dayKey(m.created_at);
      if (d !== last) {
        out.push({ kind: "day", key: `day-${d}`, label: d === today ? "Today" : d === yesterday ? "Yesterday" : formatDay(m.created_at) });
        last = d;
      }
      const seen = !!lastMine && m.id === lastMine.id && readAt >= new Date(m.created_at).getTime();
      out.push({ kind: "msg", key: m.id, msg: m, mine: m.sender_id === me, seen });
    }
    return out.reverse();
  }, [messages, me, now, otherReadAt]);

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

  const blocked = header?.blocked_by_me || header?.blocked_me;
  const waiting = header?.status === "request" && header.i_started;

  // Tap the name: the chat's details page (View profile, nickname, background...).
  const openDetails = () => router.push({ pathname: "/chat-info/[id]", params: { id } });
  // Under the name: @username (players) or what kind of chat it is.
  const headerSub = header
    ? header.other_username && header.title !== `@${header.other_username}`
      ? `@${header.other_username}`
      : header.turf_name
        ? `Turf chat · ${header.turf_name}`
        : header.other_kind === "owner"
          ? "Turf owner"
          : "Player"
    : "";

  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding" keyboardVerticalOffset={headerHeight}>
      <Stack.Screen
        options={{
          headerTitle: () =>
            header ? (
              <Pressable onPress={openDetails} style={styles.headerTitle} accessibilityLabel="Chat details">
                <Avatar path={header.avatar_path} name={header.title.replace(/^@/, "")} size={32} />
                <View>
                  <Text style={styles.headerName} numberOfLines={1}>
                    {header.title}
                  </Text>
                  <Text style={styles.headerSub} numberOfLines={1}>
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
                {header.status === "active" && !header.blocked_by_me && !header.blocked_me ? (
                  <>
                    <Pressable onPress={() => call("voice")} hitSlop={8} accessibilityLabel="Voice call">
                      <MaterialCommunityIcons name="phone-outline" size={23} color={colors.text} />
                    </Pressable>
                    <Pressable onPress={() => call("video")} hitSlop={8} accessibilityLabel="Video call">
                      <MaterialCommunityIcons name="video-outline" size={26} color={colors.text} />
                    </Pressable>
                  </>
                ) : null}
                <Pressable onPress={() => (searching ? closeSearch() : setSearching(true))} hitSlop={10} accessibilityLabel="Search in chat">
                  <MaterialCommunityIcons name={searching ? "close" : "magnify"} size={24} color={colors.text} />
                </Pressable>
                <MoreMenu
                  color={colors.text}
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

      {searching ? (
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
      {searching && hits ? (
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

      {!messages || header === undefined ? (
        <View style={styles.centre}>
          {error ? <Text style={styles.error}>{error}</Text> : <ActivityIndicator color={colors.accent} />}
        </View>
      ) : !header ? (
        <View style={styles.centre}>
          <Text style={styles.error}>This chat isn&apos;t available.</Text>
        </View>
      ) : (
        <FlatList
          ref={list}
          inverted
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
              <Text style={styles.day}>{item.label}</Text>
            ) : (
              <Animated.View
                entering={FadeInUp.duration(220).easing(Easing.out(Easing.cubic))}
                layout={LinearTransition.duration(200)}
                style={item.key === highlight && styles.highlight}
              >
                <MessageBubble m={item.msg} mine={item.mine} me={me} otherName={header?.title ?? "them"} now={now} onLongPress={setSelected} />
                {item.seen ? <Text style={styles.seen}>Seen</Text> : null}
              </Animated.View>
            )
          }
        />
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
            <PressableScale style={styles.reqGhost} onPress={() => respondChatRequest(id, false).then(() => { refreshBadge(); router.back(); })}>
              <Text style={styles.reqDanger}>Delete</Text>
            </PressableScale>
            <PressableScale style={styles.reqAccept} onPress={() => respondChatRequest(id, true).then(() => { refreshBadge(); loadHeader(); })}>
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
      ) : header ? (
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
      />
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
  headerTitle: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    maxWidth: 230,
  },
  headerName: {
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
