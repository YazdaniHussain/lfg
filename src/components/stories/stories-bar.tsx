import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { ZoomIn } from "react-native-reanimated";

import { Avatar } from "@/components/avatar";
import { colors, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { fetchStoryFeed, type FeedRow } from "@/lib/stories";

// The row of story rings at the top of Chats. A bright ring = something you
// haven't seen. "Your story" is always first: tap to post (or watch yours).
export function StoriesBar() {
  const { profile } = useAuth();
  const [feed, setFeed] = useState<FeedRow[]>([]);

  useFocusEffect(
    useCallback(() => {
      fetchStoryFeed()
        .then(setFeed)
        .catch(() => setFeed([]));
    }, [])
  );

  const mine = feed.find((f) => f.is_me);
  const others = feed.filter((f) => !f.is_me);
  const open = (f: FeedRow, i: number) =>
    router.push({
      pathname: "/story/[userId]",
      params: {
        userId: f.user_id,
        name: f.name,
        avatar: f.avatar_path ?? "",
        next: others
          .slice(i + 1)
          .map((o) => o.user_id)
          .join(","),
      },
    });

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bar} contentContainerStyle={styles.row}>
      {/* Your story */}
      <Animated.View entering={ZoomIn.duration(250)} style={styles.item}>
        <Pressable
          onPress={() =>
            mine
              ? router.push({
                  pathname: "/story/[userId]",
                  params: { userId: mine.user_id, name: "Your story", avatar: mine.avatar_path ?? "", next: "" },
                })
              : router.push("/story/new")
          }
          onLongPress={() => router.push("/story/new")}
          style={[styles.ring, mine ? styles.ringSeen : styles.ringNone]}
        >
          <Avatar path={profile?.avatar_path ?? null} name={profile?.username ?? profile?.full_name ?? "?"} size={58} />
        </Pressable>
        <Pressable onPress={() => router.push("/story/new")} style={styles.plus} accessibilityLabel="Add a story" hitSlop={6}>
          <MaterialCommunityIcons name="plus" size={16} color={colors.onAccent} />
        </Pressable>
        <Text style={styles.name} numberOfLines={1}>
          Your story
        </Text>
      </Animated.View>

      {others.map((f, i) => (
        <Animated.View key={f.user_id} entering={ZoomIn.delay(60 * (i + 1)).duration(250)} style={styles.item}>
          <Pressable onPress={() => open(f, i)} style={[styles.ring, f.all_seen ? styles.ringSeen : styles.ringNew]}>
            <Avatar path={f.avatar_path} name={f.name.replace(/^@/, "")} size={58} />
          </Pressable>
          <Text style={[styles.name, !f.all_seen && styles.nameNew]} numberOfLines={1}>
            {f.name.replace(/^@/, "")}
          </Text>
        </Animated.View>
      ))}
      {others.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>Stories from people you follow show up here.</Text>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexGrow: 0, // only as tall as the rings (it used to stretch when the chat list was short)
  },
  row: {
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    alignItems: "flex-start",
  },
  item: {
    width: 70,
    alignItems: "center",
    gap: 4,
  },
  ring: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
  },
  ringNew: {
    borderColor: colors.accent,
  },
  ringSeen: {
    borderColor: colors.border,
  },
  ringNone: {
    borderColor: "transparent",
  },
  plus: {
    position: "absolute",
    top: 46,
    right: 2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.accent,
    borderColor: colors.background,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  name: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "700",
  },
  nameNew: {
    color: colors.text,
  },
  empty: {
    justifyContent: "center",
    height: 68,
    maxWidth: 200,
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 12,
  },
});
