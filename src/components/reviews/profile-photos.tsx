import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { Easing, FadeOut, LinearTransition, ZoomIn } from "react-native-reanimated";

import { Appear } from "@/components/appear";
import { PressableScale } from "@/components/pressable-scale";
import { PhotoViewer, type ViewerPhoto } from "@/components/reviews/photo-viewer";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import type { ProfilePhoto } from "@/lib/profiles";
import { fetchMyReviews, removeReviewPhoto } from "@/lib/reviews";
import { mediaUrl } from "@/lib/turfs";

type Props = {
  photos: ProfilePhoto[];
  isMe: boolean;
  username: string;
};

// A 3-column grid (like Instagram) of the player's turf photos. Each one is
// tagged with the turf it was taken at; tap to view it big and open the turf.
// On your own profile, the big view also has "Delete photo".
export function ProfilePhotos({ photos, isMe, username }: Props) {
  const [viewing, setViewing] = useState<ViewerPhoto | null>(null);
  const [items, setItems] = useState(photos);
  const [reviewOf, setReviewOf] = useState<Map<string, string>>(new Map()); // photo path -> your review id

  // Your own profile: find which of your reviews each photo belongs to.
  useEffect(() => {
    if (!isMe) return;
    fetchMyReviews()
      .then((mine) => {
        const map = new Map<string, string>();
        for (const r of mine.values()) for (const path of r.photo_paths) map.set(path, r.id);
        setReviewOf(map);
      })
      .catch(() => setReviewOf(new Map())); // no delete button then; viewing still works
  }, [isMe]);

  async function deletePhoto(path: string) {
    const reviewId = reviewOf.get(path);
    if (!reviewId) throw new Error("Couldn't find this photo's review. Pull down to refresh and try again.");
    await removeReviewPhoto(reviewId, path);
    setItems((list) => list.filter((p) => p.path !== path)); // the other tiles slide over
  }

  return (
    <Appear index={4} style={styles.wrap}>
      <Text style={styles.heading}>Turf photos</Text>

      {isMe && items.length > 0 ? <Text style={styles.hint}>Tap a photo to view or delete it.</Text> : null}

      {items.length === 0 ? (
        <View style={styles.empty}>
          <MaterialCommunityIcons name="camera-outline" size={36} color={colors.textMuted} />
          <Text style={styles.muted}>
            {isMe
              ? "After a game, rate the turf and add photos. They'll show up here."
              : `@${username} hasn't shared any turf photos yet.`}
          </Text>
        </View>
      ) : (
        <View style={styles.grid}>
          {items.map((p, i) => (
            <Animated.View
              key={p.path}
              // Tiles pop in one by one; a deleted one fades and the rest slide over.
              entering={ZoomIn.delay(Math.min(i, 12) * 45).duration(260).easing(Easing.out(Easing.cubic))}
              exiting={FadeOut.duration(200)}
              layout={LinearTransition.duration(250)}
              style={styles.cell}
            >
              <PressableScale
                style={styles.fill}
                onPress={() =>
                  setViewing({
                    path: p.path,
                    caption: `at ${p.turf_name}`,
                    action: {
                      label: "Open turf",
                      onPress: () => router.push({ pathname: "/turf/[id]", params: { id: p.turf_id } }),
                    },
                    onDelete: isMe && reviewOf.has(p.path) ? () => deletePhoto(p.path) : undefined,
                  })
                }
              >
                <Image source={{ uri: mediaUrl(p.path) }} style={styles.fill} contentFit="cover" transition={200} />
                <View style={styles.tag}>
                  <MaterialCommunityIcons name="map-marker" size={10} color={colors.onAccent} />
                  <Text style={styles.tagText} numberOfLines={1}>
                    {p.turf_name}
                  </Text>
                </View>
              </PressableScale>
            </Animated.View>
          ))}
        </View>
      )}

      <PhotoViewer photo={viewing} onClose={() => setViewing(null)} />
    </Appear>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.md,
  },
  heading: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "800",
  },
  hint: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    marginTop: -spacing.sm,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
  },
  cell: {
    width: "32.5%", // 3 per row with the small gaps
    aspectRatio: 1,
    borderRadius: radius.sm,
    overflow: "hidden",
    backgroundColor: colors.card,
  },
  fill: {
    width: "100%",
    height: "100%",
  },
  tag: {
    position: "absolute",
    left: 4,
    right: 4,
    bottom: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    alignSelf: "flex-start",
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  tagText: {
    flexShrink: 1,
    color: colors.onAccent,
    fontSize: 10,
    fontWeight: "800",
  },
  empty: {
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.lg,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  muted: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    textAlign: "center",
  },
});
