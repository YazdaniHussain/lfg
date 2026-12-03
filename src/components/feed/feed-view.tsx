import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

import { Avatar } from "@/components/avatar";
import { EmptyState } from "@/components/empty-state";
import { PostCard } from "@/components/feed/post-card";
import { limeRefresh } from "@/components/lime-refresh";
import { SkeletonList } from "@/components/skeleton";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { fetchFeed, fetchTaggedPosts, type Post } from "@/lib/feed-posts";

// The feed: posts from you, people you follow, turfs you follow and their
// owners, newest first; more load as you scroll. With a turf it shows every
// post tagged with that turf instead. Used by the Posts tab and /feed.
export function FeedView({ turf, name }: { turf?: string; name?: string }) {
  const { session, profile } = useAuth();
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [more, setMore] = useState(true); // there may be older posts
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(async () => {
    const rows = turf ? await fetchTaggedPosts(turf, 100) : await fetchFeed();
    setPosts(rows);
    setMore(!turf && rows.length === 20);
  }, [turf]);

  useFocusEffect(
    useCallback(() => {
      if (session) load().catch(() => setPosts([]));
    }, [load, session])
  );

  async function refresh() {
    setRefreshing(true);
    await load().catch(() => undefined);
    setRefreshing(false);
  }

  async function loadMore() {
    if (!more || loadingMore || !posts?.length || turf) return;
    setLoadingMore(true);
    try {
      const older = await fetchFeed(posts[posts.length - 1].created_at);
      setPosts([...posts, ...older]);
      setMore(older.length === 20);
    } finally {
      setLoadingMore(false);
    }
  }

  const update = (p: Post) => setPosts((list) => list?.map((x) => (x.id === p.id ? p : x)) ?? list);
  const drop = (id: string) => setPosts((list) => list?.filter((x) => x.id !== id) ?? list);
  const newPost = () => router.push(turf ? { pathname: "/post/new", params: { turf, turfName: name ?? "" } } : "/post/new");

  if (!session) {
    return (
      <View style={styles.screen}>
        <EmptyState
          icon="image-multiple-outline"
          title="Posts from your people"
          text="Log in to see posts from players and turfs you follow, and share your own."
          action={{ label: "Log in", onPress: () => router.push("/login") }}
        />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      {!posts ? (
        <SkeletonList count={3} />
      ) : (
        <FlatList
          data={posts}
          keyExtractor={(p) => p.id}
          // "Share a game photo...": one slim row at the top to post
          ListHeaderComponent={
            <Pressable style={({ pressed }) => [styles.compose, pressed && styles.pressed]} onPress={newPost} accessibilityLabel="New post">
              <Avatar path={profile?.avatar_path ?? null} name={profile?.username ?? profile?.full_name ?? "?"} size={34} />
              <Text style={styles.composeText} numberOfLines={1}>
                {turf ? `Played at ${name ?? "this turf"}? Share a photo` : "Share a game photo..."}
              </Text>
              <MaterialCommunityIcons name="image-plus" size={24} color={colors.accent} />
            </Pressable>
          }
          renderItem={({ item, index }) => (
            <Animated.View entering={FadeInDown.delay(Math.min(index, 4) * 60).duration(260)}>
              <PostCard post={item} onChange={update} onDeleted={() => drop(item.id)} />
            </Animated.View>
          )}
          ItemSeparatorComponent={() => <View style={styles.gap} />}
          refreshControl={limeRefresh(refreshing, refresh)}
          onEndReached={loadMore}
          onEndReachedThreshold={0.6}
          ListFooterComponent={loadingMore ? <ActivityIndicator color={colors.accent} style={styles.more} /> : undefined}
          ListEmptyComponent={
            <EmptyState
              icon="image-multiple-outline"
              title={turf ? "No posts here yet" : "Your feed is empty"}
              text={
                turf
                  ? "Played here? Post a photo and tag this turf."
                  : "Follow players and turfs to see their posts here, or share your own."
              }
              action={turf ? undefined : { label: "Find players", onPress: () => router.push("/search") }}
            />
          }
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
  compose: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    margin: spacing.md,
    padding: 6,
    paddingRight: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
  },
  pressed: {
    opacity: 0.7,
  },
  composeText: {
    flex: 1,
    color: colors.textMuted,
    fontSize: fontSize.md,
  },
  gap: {
    height: spacing.sm,
    backgroundColor: colors.card,
  },
  more: {
    padding: spacing.lg,
  },
});
