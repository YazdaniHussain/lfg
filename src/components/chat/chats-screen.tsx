import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, ScrollView, StyleSheet, Text, View } from "react-native";

import { Appear } from "@/components/appear";
import { Avatar } from "@/components/avatar";
import { ChatRowActions } from "@/components/chat/chat-row-actions";
import { FavRowBackdrop } from "@/components/chat/fav-row-themes";
import { FavAvatarRing, FavStar } from "@/components/chat/fav-star";
import { StoriesBar } from "@/components/stories/stories-bar";
import { EmptyState } from "@/components/empty-state";
import { PrimaryButton } from "@/components/form/primary-button";
import { limeRefresh } from "@/components/lime-refresh";
import { PressableScale } from "@/components/pressable-scale";
import { SkeletonList } from "@/components/skeleton";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { fetchChats, useChat, type ChatSummary } from "@/lib/chat";
import { timeAgo } from "@/lib/notification-types";

type Filter = "all" | "favourites" | "groups" | "turfs" | "requests";

// The Chats tab (players and owners): official turf chats + everyday chats
// with friends, and message requests, like Instagram.
export function ChatsScreen() {
  const { session } = useAuth();
  const { requests, hiddenUnread, version } = useChat();
  const [chats, setChats] = useState<ChatSummary[] | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [refreshing, setRefreshing] = useState(false);
  const [selected, setSelected] = useState<ChatSummary | null>(null); // long-pressed chat
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!session) return;
    fetchChats()
      .then((rows) => {
        setChats(rows);
        setError(null);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setRefreshing(false));
  }, [session]);
  useFocusEffect(load);
  useEffect(load, [version, load]); // a message arrived or a chat changed

  if (!session) {
    return (
      <View style={styles.screen}>
        <EmptyState
          icon="message-text-outline"
          title="Chat with players and turfs"
          text="Log in to message friends, share your bookings and plan games."
          action={{ label: "Log in", onPress: () => router.push("/login") }}
        />
      </View>
    );
  }

  const all = chats ?? [];
  const archivedCount = all.filter((c) => c.archived).length;
  const inbox = all.filter((c) => !c.is_request && !c.archived);
  const shown =
    filter === "requests"
      ? all.filter((c) => c.is_request)
      : filter === "favourites"
        ? inbox.filter((c) => c.favorite)
        : filter === "groups"
          ? inbox.filter((c) => c.other_kind === "group")
          : filter === "turfs"
            ? inbox.filter((c) => c.turf_name)
            : inbox;

  // Short enough to fit on one line: All · ★ (favourites) · Groups · Turfs · Requests.
  const FILTERS: { value: Filter; label: string }[] = [
    { value: "all", label: "All" },
    { value: "favourites", label: "★" },
    { value: "groups", label: "Groups" },
    { value: "turfs", label: "Turfs" },
    { value: "requests", label: requests ? `Requests ${requests}` : "Requests" },
  ];

  return (
    <View style={styles.screen}>
      {/* stories: yours first, then people you follow */}
      <StoriesBar />
      {/* one line: the filters slide sideways, New message stays at the end */}
      <View style={styles.top}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filters} contentContainerStyle={styles.filterRow}>
          {FILTERS.map((f) => (
            <PressableScale key={f.value} onPress={() => setFilter(f.value)} style={[styles.chip, filter === f.value && styles.chipOn]}>
              <Text style={[styles.chipText, filter === f.value && styles.chipTextOn]}>{f.label}</Text>
            </PressableScale>
          ))}
        </ScrollView>
        <PressableScale onPress={() => router.push("/new-chat")} style={styles.newButton} accessibilityLabel="New message">
          <MaterialCommunityIcons name="pencil-plus-outline" size={18} color={colors.onAccent} />
        </PressableScale>
      </View>

      {!chats ? (
        error ? (
          <Text style={styles.error}>{error}</Text>
        ) : (
          <SkeletonList count={6} />
        )
      ) : (
        <FlatList
          key={filter}
          data={shown}
          keyExtractor={(c) => c.id}
          contentContainerStyle={styles.list}
          refreshControl={limeRefresh(refreshing, () => {
            setRefreshing(true);
            load();
          })}
          ListEmptyComponent={
            filter === "requests" ? (
              <EmptyState icon="email-outline" title="No requests" text="Messages from people you don't follow show up here first." />
            ) : filter === "turfs" ? (
              <EmptyState icon="soccer-field" title="No turf chats" text="Open a turf and tap Message to ask the owner anything." />
            ) : (
              <View>
                <EmptyState
                  icon="message-text-outline"
                  title="No chats yet"
                  text="Message a friend, share your booking pass or start a Huddle."
                />
                <View style={styles.cta}>
                  <PrimaryButton title="New message" onPress={() => router.push("/new-chat")} />
                </View>
              </View>
            )
          }
          ListHeaderComponent={
            // Hidden chats with new messages: a quiet row, no names or previews.
            filter === "all" && (hiddenUnread > 0 || archivedCount > 0) ? (
              <View>
                {archivedCount > 0 ? (
                  <PressableScale
                    style={styles.hiddenRow}
                    onPress={() => router.push({ pathname: "/hidden-chats", params: { list: "archived" } })}
                  >
                    <MaterialCommunityIcons name="archive-outline" size={18} color={colors.accent} />
                    <Text style={styles.hiddenText}>Archived</Text>
                    <Text style={styles.hiddenNew}>{archivedCount}</Text>
                    <MaterialCommunityIcons name="chevron-right" size={18} color={colors.textMuted} />
                  </PressableScale>
                ) : null}
                {hiddenUnread > 0 ? (
                  <PressableScale style={styles.hiddenRow} onPress={() => router.push("/hidden-chats")}>
                    <MaterialCommunityIcons name="lock-outline" size={18} color={colors.accent} />
                    <Text style={styles.hiddenText}>Hidden chats</Text>
                    <Text style={styles.hiddenNew}>{hiddenUnread} new</Text>
                    <MaterialCommunityIcons name="chevron-right" size={18} color={colors.textMuted} />
                  </PressableScale>
                ) : null}
              </View>
            ) : undefined
          }
          renderItem={({ item, index }) => (
            <Appear index={Math.min(index, 8)}>
              <ChatRow item={item} onLongPress={setSelected} />
            </Appear>
          )}
        />
      )}
      {/* long-press a chat: pin, mute messages / calls, delete */}
      <ChatRowActions chat={selected} onClose={() => setSelected(null)} onChanged={load} />
    </View>
  );
}

// One chat in a list (also used by Hidden chats).
export function ChatRow({ item, onLongPress }: { item: ChatSummary; onLongPress?: (c: ChatSummary) => void }) {
  return (
    <PressableScale
      style={[styles.row, item.unread > 0 && styles.rowUnread, item.favorite && styles.rowFav]}
      onPress={() => router.push({ pathname: "/chat/[id]", params: { id: item.id } })}
      onLongPress={onLongPress ? () => onLongPress(item) : undefined}
      delayLongPress={350}
    >
      {/* favourites: the app icon's style behind the row, with a shimmer */}
      {item.favorite ? <FavRowBackdrop /> : null}
      {item.favorite ? (
        <FavAvatarRing size={52}>
          <Avatar path={item.avatar_path} name={item.title.replace(/^@/, "")} size={52} />
        </FavAvatarRing>
      ) : (
        <Avatar path={item.avatar_path} name={item.title.replace(/^@/, "")} size={52} />
      )}
      <View style={styles.flex1}>
        <View style={styles.topLine}>
          <Text style={[styles.title, item.unread > 0 && styles.titleUnread]} numberOfLines={1}>
            {item.title}
          </Text>
          {item.muted ? <MaterialCommunityIcons name="bell-off-outline" size={14} color={colors.textMuted} /> : null}
          {item.pinned ? <MaterialCommunityIcons name="pin" size={14} color={colors.accent} /> : null}
          {item.last_message_at ? <Text style={styles.time}>{timeAgo(item.last_message_at)}</Text> : null}
        </View>
        {item.turf_name ? (
          <View style={styles.official}>
            <MaterialCommunityIcons name="check-decagram" size={12} color={colors.accent} />
            <Text style={styles.officialText} numberOfLines={1}>
              Turf chat · {item.turf_name}
            </Text>
          </View>
        ) : null}
        <Text style={[styles.preview, item.unread > 0 && styles.previewUnread]} numberOfLines={1}>
          {item.blocked_by_me ? "Blocked · " : ""}
          {item.last_from_me ? "You: " : ""}
          {item.last_message}
        </Text>
      </View>
      {/* favourites: a star on the right (its look follows your app icon) */}
      {item.favorite ? <FavStar size={18} /> : null}
      {item.unread > 0 ? (
        <View style={[styles.badge, item.muted && styles.badgeMuted]}>
          <Text style={styles.badgeText}>{item.unread > 9 ? "9+" : item.unread}</Text>
        </View>
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  hiddenRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.sm,
    borderRadius: radius.pill,
    borderColor: colors.border,
    borderWidth: 1,
    borderStyle: "dashed",
  },
  hiddenText: {
    flex: 1,
    color: colors.text,
    fontWeight: "800",
    fontSize: fontSize.sm,
  },
  hiddenNew: {
    color: colors.accent,
    fontWeight: "900",
    fontSize: fontSize.sm,
  },
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  top: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingLeft: spacing.lg,
    paddingRight: spacing.lg,
    paddingTop: spacing.xs,
  },
  filters: {
    flex: 1,
    flexGrow: 1,
  },
  filterRow: {
    gap: spacing.xs,
    alignItems: "center",
  },
  chip: {
    paddingVertical: 5,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderColor: colors.border,
    borderWidth: 1.5,
  },
  chipOn: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  chipText: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
  chipTextOn: {
    color: colors.onAccent,
    fontWeight: "900",
  },
  newButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  list: {
    padding: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.sm,
  },
  cta: {
    paddingHorizontal: spacing.xl,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  rowFav: {
    borderColor: colors.accent,
    borderWidth: 1.5,
  },
  rowUnread: {
    borderColor: colors.accent,
    backgroundColor: colors.accentSurface,
  },
  flex1: {
    flex: 1,
    gap: 2,
  },
  topLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  title: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  titleUnread: {
    color: colors.accent,
  },
  time: {
    color: colors.textMuted,
    fontSize: 11,
  },
  official: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  officialText: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "700",
  },
  preview: {
    color: colors.textMuted,
    fontSize: fontSize.md,
  },
  previewUnread: {
    color: colors.text,
    fontWeight: "700",
  },
  badge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeMuted: {
    backgroundColor: colors.textMuted,
  },
  badgeText: {
    color: colors.onAccent,
    fontSize: 11,
    fontWeight: "900",
  },
  error: {
    color: colors.danger,
    padding: spacing.lg,
  },
});
