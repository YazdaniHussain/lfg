import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import Animated, { ZoomIn } from "react-native-reanimated";

import { PostPhoto } from "@/components/feed/post-card";
import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import type { Post } from "@/lib/feed-posts";

// A 3-column grid of posts (first photo of each), like Instagram. Tiles pop in
// one after another; tap one to open the post.
export function PostGrid({ posts, empty }: { posts: Post[]; empty?: string }) {
  if (!posts.length) {
    return empty ? <Text style={styles.empty}>{empty}</Text> : null;
  }
  return (
    <View style={styles.grid}>
      {posts.map((p, i) => (
        <Animated.View key={p.id} entering={ZoomIn.delay(Math.min(i, 12) * 35).duration(220)} style={styles.cell}>
          <PressableScale
            style={styles.tile}
            onPress={() => router.push({ pathname: "/post/[id]", params: { id: p.id } })}
            accessibilityLabel={`Post by ${p.author}`}
          >
            <PostPhoto path={p.media_paths[0]} />
            {p.media_paths.length > 1 ? (
              <MaterialCommunityIcons name="checkbox-multiple-blank" size={16} color="#FFFFFF" style={styles.multi} />
            ) : null}
          </PressableScale>
        </Animated.View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginHorizontal: -1,
  },
  cell: {
    width: "33.333%",
    padding: 1,
  },
  tile: {
    aspectRatio: 1,
    borderRadius: radius.sm,
    overflow: "hidden",
    backgroundColor: colors.card,
  },
  multi: {
    position: "absolute",
    top: 6,
    right: 6,
  },
  empty: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    textAlign: "center",
    paddingVertical: spacing.lg,
  },
});
