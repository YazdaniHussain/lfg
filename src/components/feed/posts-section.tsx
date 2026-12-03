import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState, type ComponentProps } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { PostGrid } from "@/components/feed/post-grid";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { fetchTaggedPosts, fetchUserPosts, type Post } from "@/lib/feed-posts";

// Someone's posts as a grid (profiles: by user id for owners, @username for players).
export function UserPosts({ userId, username, isMe }: { userId?: string; username?: string; isMe: boolean }) {
  const [posts, setPosts] = useState<Post[] | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!userId && !username) return;
      fetchUserPosts({ userId, username })
        .then(setPosts)
        .catch(() => setPosts([]));
    }, [userId, username])
  );
  if (!posts) return null;
  return (
    <View style={styles.gap}>
      {isMe ? (
        <Pressable onPress={() => router.push("/post/new")} style={styles.newRow}>
          <MaterialCommunityIcons name="plus-box-outline" size={20} color={colors.accent} />
          <Text style={styles.newText}>New post</Text>
        </Pressable>
      ) : null}
      <PostGrid posts={posts} empty={isMe ? "Share your first post: a game photo, your team, a win." : "No posts yet."} />
    </View>
  );
}

// Turf page: the latest posts tagged with this turf (6), "See all" and "Post here".
export function TurfTaggedPosts({ turfId, turfName }: { turfId: string; turfName: string }) {
  const [posts, setPosts] = useState<Post[] | null>(null);
  useFocusEffect(
    useCallback(() => {
      fetchTaggedPosts(turfId, 7)
        .then(setPosts)
        .catch(() => setPosts(null)); // logged out: no posts section
    }, [turfId])
  );
  if (!posts) return null;
  return (
    <View style={styles.gap}>
      <View style={styles.head}>
        <Text style={styles.heading}>Posts</Text>
        <Pressable onPress={() => router.push({ pathname: "/post/new", params: { turf: turfId, turfName } })} hitSlop={6}>
          <Text style={styles.link}>+ Post here</Text>
        </Pressable>
      </View>
      <PostGrid posts={posts.slice(0, 6)} empty="No posts yet. Played here? Share a photo." />
      {posts.length > 6 ? (
        <Pressable onPress={() => router.push({ pathname: "/feed", params: { turf: turfId, name: turfName } })} hitSlop={6}>
          <Text style={styles.link}>See all posts ›</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];

// A slim bar of icons (e.g. ▦ Posts | ★ Photos); a line slides under the chosen one.
export function IconTabs<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; icon: IconName; label: string }[];
}) {
  const [width, setWidth] = useState(0);
  const one = options.length ? width / options.length : 0;
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );
  const x = useSharedValue(0);
  useEffect(() => {
    x.set(withTiming(index * one, { duration: 220, easing: Easing.out(Easing.cubic) }));
  }, [index, one, x]);
  const line = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  return (
    <View style={styles.tabs} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {options.map((o) => (
        <Pressable key={o.value} style={styles.tab} onPress={() => onChange(o.value)} accessibilityLabel={o.label}>
          <MaterialCommunityIcons name={o.icon} size={22} color={o.value === value ? colors.text : colors.textMuted} />
          <Text style={[styles.tabText, o.value === value && styles.tabTextOn]}>{o.label}</Text>
        </Pressable>
      ))}
      <Animated.View style={[styles.line, { width: one }, line]} />
    </View>
  );
}

const styles = StyleSheet.create({
  gap: {
    gap: spacing.sm,
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  heading: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "900",
  },
  link: {
    color: colors.accent,
    fontWeight: "800",
    fontSize: fontSize.sm,
  },
  newRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingVertical: 5,
    paddingHorizontal: spacing.md,
  },
  newText: {
    color: colors.text,
    fontWeight: "800",
    fontSize: fontSize.sm,
  },
  tabs: {
    flexDirection: "row",
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
  },
  tab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: spacing.sm,
  },
  tabText: {
    color: colors.textMuted,
    fontWeight: "700",
    fontSize: fontSize.sm,
  },
  tabTextOn: {
    color: colors.text,
    fontWeight: "900",
  },
  line: {
    position: "absolute",
    bottom: -1,
    left: 0,
    height: 2,
    backgroundColor: colors.accent,
  },
});
