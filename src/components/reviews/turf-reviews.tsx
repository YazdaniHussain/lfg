import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, FadeIn, FadeInDown, FadeInRight } from "react-native-reanimated";

import { Avatar } from "@/components/avatar";
import { PressableScale } from "@/components/pressable-scale";
import { PhotoViewer, type ViewerPhoto } from "@/components/reviews/photo-viewer";
import { Stars } from "@/components/stars";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { averageRating, fetchTurfReviews, type TurfReview } from "@/lib/reviews";
import { formatDay } from "@/lib/time";
import { mediaUrl } from "@/lib/turfs";
import { useCountUp } from "@/lib/use-count-up";

const FIRST_SHOWN = 3;

type Props = {
  turfId: string;
  ratingSum: number;
  ratingCount: number;
};

const nameOf = (r: TurfReview) => (r.username ? `@${r.username}` : "Private player");

// Turf page: the rating, "Players who played here" photos and the latest reviews.
export function TurfReviews({ turfId, ratingSum, ratingCount }: Props) {
  const [reviews, setReviews] = useState<TurfReview[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [viewing, setViewing] = useState<ViewerPhoto | null>(null);

  useEffect(() => {
    fetchTurfReviews(turfId)
      .then(setReviews)
      .catch((e: Error) => setError(e.message));
  }, [turfId]);

  const average = averageRating(ratingSum, ratingCount);
  // The big number rolls up from 0.0 (counted in tenths so it can be whole numbers).
  const shownTenths = useCountUp(Math.round((average ?? 0) * 10), 700, 0);

  // Every review photo, newest first, with who took it.
  const photos = (reviews ?? []).flatMap((r) =>
    r.photo_paths.map((path) => ({ path, review: r }))
  );
  const openProfile = (r: TurfReview) =>
    r.username ? () => router.push({ pathname: "/u/[username]", params: { username: r.username! } }) : undefined;

  const all = reviews ?? [];
  const list = showAll ? all : all.slice(0, FIRST_SHOWN);

  return (
    <View style={styles.wrap}>
      <Text style={styles.heading}>Ratings & reviews</Text>

      {/* Summary: big average, stars, count. */}
      <View style={styles.summary}>
        <Text style={styles.average}>{average === null ? "–" : (shownTenths / 10).toFixed(1)}</Text>
        <View style={styles.summaryRight}>
          <Stars value={average ?? 0} size={20} />
          <Text style={styles.muted}>
            {ratingCount === 0
              ? "No ratings yet. Play here and be the first!"
              : `${ratingCount} ${ratingCount === 1 ? "rating" : "ratings"} from players who played here`}
          </Text>
        </View>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {!reviews && !error ? <ActivityIndicator color={colors.accent} /> : null}

      {/* Players who played here: their photos, sliding in from the right. */}
      {photos.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.subheading}>Players who played here</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photoRow}>
            {photos.map(({ path, review }, i) => (
              <Animated.View
                key={path}
                entering={FadeInRight.delay(Math.min(i, 8) * 60).duration(320).easing(Easing.out(Easing.cubic))}
              >
                <PressableScale
                  onPress={() =>
                    setViewing({
                      path,
                      caption: nameOf(review),
                      action: review.username ? { label: "Profile", onPress: openProfile(review)! } : undefined,
                    })
                  }
                >
                  <Image source={{ uri: mediaUrl(path) }} style={styles.photo} contentFit="cover" transition={200} />
                  <Text style={styles.photoBy} numberOfLines={1}>
                    {nameOf(review)}
                  </Text>
                </PressableScale>
              </Animated.View>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {/* Latest reviews. */}
      {list.map((r, i) => (
        <Animated.View
          key={r.id}
          entering={FadeInDown.delay(i < FIRST_SHOWN ? i * 60 : 0).duration(300).easing(Easing.out(Easing.cubic))}
          style={styles.review}
        >
          <View style={styles.reviewHead}>
            <Pressable onPress={openProfile(r)} disabled={!r.username} style={styles.who}>
              <Avatar path={r.avatar_path} name={r.username ?? "?"} size={32} />
              <View style={styles.flex1}>
                <Text style={[styles.username, !r.username && styles.private]} numberOfLines={1}>
                  {nameOf(r)}
                </Text>
                <Text style={styles.date}>{formatDay(r.created_at)}</Text>
              </View>
            </Pressable>
            <Stars value={r.stars} size={14} />
          </View>
          {r.body ? <Text style={styles.body}>{r.body}</Text> : null}
          {r.photo_paths.length > 0 ? (
            <View style={styles.thumbRow}>
              {r.photo_paths.map((path) => (
                <PressableScale key={path} onPress={() => setViewing({ path, caption: nameOf(r) })}>
                  <Image source={{ uri: mediaUrl(path) }} style={styles.thumb} contentFit="cover" />
                </PressableScale>
              ))}
            </View>
          ) : null}
        </Animated.View>
      ))}

      {all.length > FIRST_SHOWN ? (
        <Animated.View entering={FadeIn}>
          <PressableScale style={styles.more} onPress={() => setShowAll((v) => !v)}>
            <Text style={styles.moreText}>{showAll ? "Show fewer" : `Show all ${all.length} reviews`}</Text>
          </PressableScale>
        </Animated.View>
      ) : null}

      <PhotoViewer photo={viewing} onClose={() => setViewing(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.md,
  },
  flex1: {
    flex: 1,
  },
  heading: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "800",
  },
  subheading: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  section: {
    gap: spacing.sm,
  },
  summary: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.lg,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  average: {
    color: colors.accent,
    fontSize: 48,
    fontWeight: "900",
    minWidth: 80,
  },
  summaryRight: {
    flex: 1,
    gap: spacing.xs,
  },
  photoRow: {
    gap: spacing.sm,
  },
  photo: {
    width: 130,
    height: 130,
    borderRadius: radius.md,
    backgroundColor: colors.card,
  },
  photoBy: {
    width: 130,
    color: colors.textMuted,
    fontSize: fontSize.sm,
    marginTop: spacing.xs,
  },
  review: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  reviewHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  who: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  username: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  private: {
    color: colors.textMuted,
  },
  date: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  body: {
    color: colors.text,
    fontSize: fontSize.md,
    lineHeight: 20,
  },
  thumbRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  thumb: {
    width: 64,
    height: 64,
    borderRadius: radius.sm,
  },
  more: {
    alignItems: "center",
    paddingVertical: spacing.sm,
  },
  moreText: {
    color: colors.accent,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  muted: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.md,
  },
});
