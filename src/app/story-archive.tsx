import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, { FadeIn, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar } from "@/components/avatar";
import { EmptyState } from "@/components/empty-state";
import { StoryCanvas } from "@/components/stories/story-canvas";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { timeAgo } from "@/lib/notification-types";
import { CANVAS_RATIO } from "@/lib/story-layout";
import { fetchStoryArchive, fetchStoryViewers, useStoryUrl, type ArchivedStory, type StoryViewer } from "@/lib/stories";
import { formatDay } from "@/lib/time";

// My story archive: every story I posted (also after its 24 hours), newest
// first. Tap one: the story, its views and likes, and who viewed it, with
// the people who liked it at the top.
export default function StoryArchiveScreen() {
  const { width } = useWindowDimensions();
  const [stories, setStories] = useState<ArchivedStory[] | null>(null);
  const [open, setOpen] = useState<ArchivedStory | null>(null);
  const [now] = useState(() => Date.now()); // "LIVE" = still within its 24 hours
  const tileW = (width - spacing.lg * 2 - spacing.sm * 2) / 3;

  useFocusEffect(
    useCallback(() => {
      fetchStoryArchive()
        .then(setStories)
        .catch(() => setStories([]));
    }, [])
  );

  if (!stories) return <ActivityIndicator color={colors.accent} style={styles.loading} />;
  return (
    <View style={styles.screen}>
      <FlatList
        data={stories}
        keyExtractor={(s) => s.id}
        numColumns={3}
        contentContainerStyle={styles.grid}
        columnWrapperStyle={styles.row}
        ListHeaderComponent={<Text style={styles.hint}>Only you can see your archive.</Text>}
        ListEmptyComponent={
          <EmptyState icon="archive-outline" title="No stories yet" text="Stories you share are kept here, even after they disappear." />
        }
        renderItem={({ item, index }) => (
          <Animated.View entering={ZoomIn.delay(Math.min(index, 12) * 30).duration(200)}>
            <Pressable onPress={() => setOpen(item)} style={[styles.tile, { width: tileW, height: tileW * CANVAS_RATIO }]}>
              <Thumb story={item} width={tileW} />
              <View style={styles.tileInfo}>
                <Text style={styles.tileDate}>{formatDay(item.created_at)}</Text>
                <Text style={styles.tileStats}>
                  👁 {item.views} · ❤️ {item.likes}
                </Text>
              </View>
              {new Date(item.expires_at).getTime() > now ? <Text style={styles.live}>LIVE</Text> : null}
            </Pressable>
          </Animated.View>
        )}
      />
      {open ? <ArchiveDetail story={open} onClose={() => setOpen(null)} /> : null}
    </View>
  );
}

function Thumb({ story, width }: { story: ArchivedStory; width: number }) {
  const url = useStoryUrl(story.layout ? null : story.media_path);
  if (story.layout) {
    return (
      <View pointerEvents="none">
        <StoryCanvas layout={story.layout} width={width} paused />
      </View>
    );
  }
  return url ? <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <View style={styles.blank} />;
}

function ArchiveDetail({ story, onClose }: { story: ArchivedStory; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [viewers, setViewers] = useState<StoryViewer[] | null>(null);
  useEffect(() => {
    fetchStoryViewers(story.id)
      .then(setViewers)
      .catch(() => setViewers([]));
  }, [story.id]);
  const previewW = Math.min(width * 0.6, 260);

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={[styles.detail, { paddingTop: insets.top + spacing.md }]}>
        <View style={styles.detailTop}>
          <Text style={styles.detailTitle}>
            {formatDay(story.created_at)} · {timeAgo(story.created_at)}
          </Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close">
            <MaterialCommunityIcons name="close" size={28} color="#FFFFFF" />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={[styles.detailBody, { paddingBottom: insets.bottom + spacing.xl }]}>
          <Animated.View entering={ZoomIn.duration(250)} style={[styles.preview, { width: previewW, height: previewW * CANVAS_RATIO }]}>
            <Thumb story={story} width={previewW} />
          </Animated.View>
          {story.caption ? <Text style={styles.caption}>{story.caption}</Text> : null}
          <View style={styles.stats}>
            <Stat icon="eye-outline" value={story.views} label="views" />
            <Stat icon="heart" value={story.likes} label="likes" />
            <Stat icon="comment-outline" value={story.comments} label="comments" />
          </View>
          <Text style={styles.section}>Seen by</Text>
          {!viewers ? (
            <ActivityIndicator color="#C6FF00" />
          ) : viewers.length === 0 ? (
            <Text style={styles.muted}>Nobody yet.</Text>
          ) : (
            // the database already puts people who liked it first
            viewers.map((v, i) => (
              <Animated.View key={v.user_id} entering={FadeIn.delay(i * 30)} style={styles.viewer}>
                <Avatar path={v.avatar_path} name={v.name.replace(/^@/, "")} size={38} />
                <View style={styles.flex1}>
                  <Text style={styles.viewerName}>{v.name}</Text>
                  <Text style={styles.muted}>{timeAgo(v.viewed_at)}</Text>
                </View>
                {v.commented ? <MaterialCommunityIcons name="comment-text-outline" size={19} color={colors.textMuted} /> : null}
                {v.liked ? <MaterialCommunityIcons name="heart" size={20} color="#FF3B6B" /> : null}
              </Animated.View>
            ))
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

function Stat({ icon, value, label }: { icon: "eye-outline" | "heart" | "comment-outline"; value: number; label: string }) {
  return (
    <View style={styles.stat}>
      <MaterialCommunityIcons name={icon} size={20} color={icon === "heart" ? "#FF3B6B" : "#FFFFFF"} />
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.muted}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  loading: {
    marginTop: spacing.xl,
  },
  grid: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
  row: {
    gap: spacing.sm,
  },
  hint: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    marginBottom: spacing.sm,
  },
  tile: {
    borderRadius: radius.md,
    overflow: "hidden",
    backgroundColor: colors.card,
  },
  blank: {
    flex: 1,
    backgroundColor: colors.card,
  },
  tileInfo: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    padding: 4,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  tileDate: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "800",
  },
  tileStats: {
    color: "#FFFFFF",
    fontSize: 10,
  },
  live: {
    position: "absolute",
    top: 4,
    left: 4,
    color: "#0B0B0B",
    backgroundColor: "#C6FF00",
    fontSize: 9,
    fontWeight: "900",
    paddingHorizontal: 4,
    borderRadius: 4,
    overflow: "hidden",
  },
  detail: {
    flex: 1,
    backgroundColor: "#0B0B0B",
  },
  detailTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
  },
  detailTitle: {
    color: "#FFFFFF",
    fontWeight: "800",
  },
  detailBody: {
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.lg,
  },
  preview: {
    borderRadius: radius.lg,
    overflow: "hidden",
    backgroundColor: "#16161A",
  },
  caption: {
    color: "#FFFFFF",
    textAlign: "center",
  },
  stats: {
    flexDirection: "row",
    gap: spacing.xl,
  },
  stat: {
    alignItems: "center",
    gap: 2,
  },
  statValue: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: fontSize.lg,
  },
  section: {
    alignSelf: "stretch",
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: fontSize.md,
  },
  viewer: {
    alignSelf: "stretch",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  flex1: {
    flex: 1,
  },
  viewerName: {
    color: "#FFFFFF",
    fontWeight: "800",
  },
  muted: {
    color: "rgba(255,255,255,0.6)",
    fontSize: 12,
  },
});
