import { router, useFocusEffect } from "expo-router";
import { useCallback, useState, type ReactNode } from "react";
import { Pressable, StyleSheet } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { colors } from "@/constants/theme";
import { fetchStoryFeed, type FeedRow } from "@/lib/stories";

// Who to look for in the story feed: me, a user id (owners), or a @username (players).
type Match = { me?: boolean; userId?: string | null; username?: string | null };

// Does this person have a story I can watch right now? Uses the same feed as
// the rings in Chats, so it follows the same "who can see it" rules.
// Checked again whenever the screen comes back into view.
export function useStoryRing({ me, userId, username }: Match): FeedRow | null {
  const [row, setRow] = useState<FeedRow | null>(null);
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      fetchStoryFeed()
        .then((feed) => {
          const hit = feed.find((f) => (me && f.is_me) || (!!userId && f.user_id === userId) || (!!username && f.name === `@${username}`));
          if (alive) setRow(hit ?? null);
        })
        .catch(() => undefined);
      return () => {
        alive = false;
      };
    }, [me, userId, username])
  );
  return row;
}

export function openStory(row: FeedRow) {
  router.push({
    pathname: "/story/[userId]",
    params: { userId: row.user_id, name: row.is_me ? "Your story" : row.name, avatar: row.avatar_path ?? "", next: "" },
  });
}

// Wraps a profile photo. With a story: a ring pops around it (lime = new,
// grey = already watched) and tapping opens the story. Without: just the photo.
export function StoryRing({ row, size, children }: { row: FeedRow | null; size: number; children: ReactNode }) {
  if (!row) return <>{children}</>;
  const box = size + 10;
  const fresh = row.is_me || !row.all_seen;
  return (
    <Pressable onPress={() => openStory(row)} accessibilityLabel="Watch story" hitSlop={4}>
      <Animated.View
        entering={FadeIn.duration(250)} // fades in (no bounce)
        style={[styles.ring, { width: box, height: box, borderRadius: box / 2 }, fresh ? styles.fresh : styles.seen]}
      >
        {children}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  ring: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
  },
  fresh: {
    borderColor: colors.accent,
  },
  seen: {
    borderColor: colors.border,
  },
});
