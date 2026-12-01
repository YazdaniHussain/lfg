import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import Animated, { FadeOutLeft, LinearTransition } from "react-native-reanimated";

import { Appear } from "@/components/appear";
import { ChatRow } from "@/components/chat/chats-screen";
import { EmptyState } from "@/components/empty-state";
import { PressableScale } from "@/components/pressable-scale";
import { SkeletonList } from "@/components/skeleton";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { fetchChats, fetchHiddenChats, setChatArchived, setChatHidden, useChat, type ChatSummary } from "@/lib/chat";

// ☰ -> Chat settings -> Hidden chats: chats you hid from your Chats list. New
// messages keep them here (only a quiet "Hidden chats · N new" shows on the
// Chats tab). With ?list=archived it shows your Archived chats instead.
export default function HiddenChatsScreen() {
  const { list } = useLocalSearchParams<{ list?: string }>();
  const archived = list === "archived";
  const { refreshBadge } = useChat();
  const [chats, setChats] = useState<ChatSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    (archived ? fetchChats().then((rows) => rows.filter((c) => c.archived)) : fetchHiddenChats())
      .then(setChats)
      .catch((e: Error) => setError(e.message));
  }, [archived]);
  useFocusEffect(load);

  async function unhide(id: string) {
    try {
      if (archived) await setChatArchived(id, false);
      else await setChatHidden(id, false);
      setChats((list) => list?.filter((c) => c.id !== id) ?? list);
      refreshBadge();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't unhide it.");
    }
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: archived ? "Archived chats" : "Hidden chats" }} />
      <View style={styles.note}>
        <MaterialCommunityIcons name={archived ? "archive-outline" : "lock-outline"} size={16} color={colors.textMuted} />
        <Text style={styles.noteText}>
          {archived
            ? "Archived chats stay here, out of your main list. They don't count on the Chats badge."
            : "Only you know these are hidden. The other person isn't told."}
        </Text>
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {!chats ? (
        <SkeletonList count={4} />
      ) : (
        <FlatList
          data={chats}
          keyExtractor={(c) => c.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            archived ? (
              <EmptyState icon="archive-outline" title="No archived chats" text="Archive a chat from its details page (tap the name at the top of a chat)." />
            ) : (
              <EmptyState icon="eye-off-outline" title="No hidden chats" text="Hide a chat from its details page (tap the name at the top of a chat)." />
            )
          }
          renderItem={({ item, index }) => (
            // slides away when you unhide it
            <Animated.View exiting={FadeOutLeft.duration(220)} layout={LinearTransition.duration(220)}>
              <Appear index={Math.min(index, 8)}>
                <View style={styles.item}>
                  <ChatRow item={item} />
                  <PressableScale style={styles.unhide} onPress={() => unhide(item.id)}>
                    <MaterialCommunityIcons name={archived ? "archive-arrow-up-outline" : "eye-outline"} size={16} color={colors.accent} />
                    <Text style={styles.unhideText}>{archived ? "Unarchive" : "Unhide"}</Text>
                  </PressableScale>
                </View>
              </Appear>
            </Animated.View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  note: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  noteText: {
    flex: 1,
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  list: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  item: {
    gap: spacing.xs,
  },
  unhide: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-end",
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderColor: colors.accent,
    borderWidth: 1.5,
  },
  unhideText: {
    color: colors.accent,
    fontWeight: "800",
    fontSize: fontSize.sm,
  },
  error: {
    color: colors.danger,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
});
