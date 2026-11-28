import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { Easing, FadeInDown, FadeOut, LinearTransition } from "react-native-reanimated";

import { MoreMenu } from "@/components/more-menu";
import { PressableScale } from "@/components/pressable-scale";
import { PhotoViewer, type ViewerPhoto } from "@/components/reviews/photo-viewer";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { timeAgo } from "@/lib/notification-types";
import { deleteTurfPost, type TurfPost } from "@/lib/posts";
import { mediaUrl } from "@/lib/turfs";

type Props = {
  posts: TurfPost[];
  turfName: string;
  canDelete?: boolean; // the owner's view: ⋯ -> Delete on each update
  onDeleted?: (id: string) => void;
};

// A turf's updates, newest first: who (the turf), when ("2d ago"), the text
// and up to 4 photos. Tap a photo to see it big.
export function TurfUpdates({ posts, turfName, canDelete, onDeleted }: Props) {
  const [viewing, setViewing] = useState<ViewerPhoto | null>(null);

  return (
    <Animated.View layout={LinearTransition.duration(250)} style={styles.list}>
      {posts.map((post, i) => (
        <Animated.View
          key={post.id}
          entering={FadeInDown.delay(Math.min(i, 6) * 60).duration(300).easing(Easing.out(Easing.cubic))}
          exiting={FadeOut.duration(200)}
          layout={LinearTransition.duration(250)}
          style={styles.card}
        >
          <View style={styles.head}>
            <View style={styles.icon}>
              <MaterialCommunityIcons name="bullhorn-outline" size={16} color={colors.onAccent} />
            </View>
            <View style={styles.flex1}>
              <Text style={styles.turf} numberOfLines={1}>
                {turfName}
              </Text>
              <Text style={styles.time}>{timeAgo(post.created_at)}</Text>
            </View>
            {canDelete ? (
              <MoreMenu
                items={[
                  {
                    label: "Delete update",
                    icon: "trash-can-outline",
                    confirm: "Delete this update and its photos?",
                    onPress: async () => {
                      await deleteTurfPost(post.id);
                      onDeleted?.(post.id);
                    },
                  },
                ]}
              />
            ) : null}
          </View>

          {post.body ? <Text style={styles.body}>{post.body}</Text> : null}
          {post.photo_paths.length > 0 ? (
            <PhotoGrid paths={post.photo_paths} onOpen={(path) => setViewing({ path, caption: turfName })} />
          ) : null}
        </Animated.View>
      ))}
      <PhotoViewer photo={viewing} onClose={() => setViewing(null)} />
    </Animated.View>
  );
}

// 1 photo: wide. 2: side by side. 3-4: a 2 x 2 grid.
function PhotoGrid({ paths, onOpen }: { paths: string[]; onOpen: (path: string) => void }) {
  const single = paths.length === 1;
  return (
    <View style={styles.grid}>
      {paths.map((path) => (
        <PressableScale
          key={path}
          onPress={() => onOpen(path)}
          style={[styles.cell, single ? styles.cellWide : paths.length === 2 ? styles.cellHalf : styles.cellQuarter]}
        >
          <Image source={{ uri: mediaUrl(path) }} style={styles.photo} contentFit="cover" transition={200} />
        </PressableScale>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: spacing.md,
  },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  icon: {
    width: 30,
    height: 30,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  flex1: {
    flex: 1,
  },
  turf: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  time: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  body: {
    color: colors.text,
    fontSize: fontSize.md,
    lineHeight: 21,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
  },
  cell: {
    borderRadius: radius.sm,
    overflow: "hidden",
    backgroundColor: colors.border,
  },
  cellWide: {
    width: "100%",
    aspectRatio: 16 / 10,
  },
  cellHalf: {
    width: "49.2%",
    aspectRatio: 1,
  },
  cellQuarter: {
    width: "49.2%",
    aspectRatio: 4 / 3,
  },
  photo: {
    width: "100%",
    height: "100%",
  },
});
