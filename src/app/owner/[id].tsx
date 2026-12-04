import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { Appear } from "@/components/appear";
import { MessageButton } from "@/components/chat/chat-buttons";
import { Avatar } from "@/components/avatar";
import { PressableScale } from "@/components/pressable-scale";
import { Stars } from "@/components/stars";
import { UserPosts } from "@/components/feed/posts-section";
import { StoryRing, useStoryRing } from "@/components/stories/story-ring";
import { SPORT_ICONS, SPORT_LABELS } from "@/constants/sports";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { fetchOwnerProfile, type OwnerProfile } from "@/lib/owner-profile";
import { averageRating } from "@/lib/reviews";
import { mediaUrl } from "@/lib/turfs";
import { useCountUp } from "@/lib/use-count-up";
import { ReportSheet } from "@/components/report-sheet";

// A turf owner's public page: photo, name, bio, Turfs · Followers · Players
// hosted, games hosted and their turfs. Never their phone or email.
export default function OwnerProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [owner, setOwner] = useState<OwnerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const story = useStoryRing({ userId: id }); // their story, if I may watch it
  const [reporting, setReporting] = useState(false);

  useEffect(() => {
    fetchOwnerProfile(id)
      .then(setOwner)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <ActivityIndicator style={styles.centre} size="large" color={colors.accent} />;
  if (!owner) {
    return (
      <View style={styles.centre}>
        <MaterialCommunityIcons name="account-question-outline" size={56} color={colors.textMuted} />
        <Text style={styles.muted}>{error ?? "This owner's page isn't available."}</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: owner.name }} />

      <Appear index={0} style={styles.header}>
        {story ? (
          <StoryRing row={story} size={104}>
            <Avatar path={owner.avatar_path} name={owner.name} size={96} />
          </StoryRing>
        ) : (
          <View style={styles.avatarRing}>
            <Avatar path={owner.avatar_path} name={owner.name} size={96} />
          </View>
        )}
        <Text style={styles.name}>{owner.name}</Text>
        <View style={styles.badgeRow}>
          <View style={styles.rolePill}>
            <MaterialCommunityIcons name="soccer-field" size={12} color={colors.accent} />
            <Text style={styles.roleText}>Turf owner</Text>
          </View>
          <Text style={styles.muted}>On LFG since {owner.member_since}</Text>
        </View>
        {owner.bio ? <Text style={styles.bio}>{owner.bio}</Text> : null}
        {!owner.is_me ? <MessageButton to={{ ownerId: owner.id }} /> : null}
      </Appear>

      {/* The numbers: all from real games and follows. */}
      <Appear index={1} style={styles.counts}>
        <Count value={owner.turfs.length} label={owner.turfs.length === 1 ? "Turf" : "Turfs"} />
        <Count value={owner.followers} label={owner.followers === 1 ? "Follower" : "Followers"} />
        <Count value={owner.players_hosted} label="Players hosted" />
      </Appear>
      <Appear index={2} style={styles.hosted}>
        <MaterialCommunityIcons name="whistle-outline" size={18} color={colors.accent} />
        <Text style={styles.hostedText}>
          {owner.games_hosted} {owner.games_hosted === 1 ? "game" : "games"} hosted on LFG
        </Text>
      </Appear>

      {/* Their turfs: tap to open (book, follow, see updates). */}
      <Appear index={3} style={styles.section}>
        <Text style={styles.sectionTitle}>Turfs</Text>
        {owner.turfs.length === 0 ? (
          <Text style={styles.muted}>No turfs listed right now.</Text>
        ) : (
          <View style={styles.grid}>
            {owner.turfs.map((t) => {
              const rating = averageRating(t.rating_sum, t.rating_count);
              return (
                <PressableScale
                  key={t.id}
                  style={styles.tile}
                  onPress={() => router.push({ pathname: "/turf/[id]", params: { id: t.id } })}
                >
                  {t.photo_path ? (
                    <Image source={{ uri: mediaUrl(t.photo_path) }} style={styles.photo} contentFit="cover" transition={200} />
                  ) : (
                    <View style={[styles.photo, styles.photoIcon]}>
                      <MaterialCommunityIcons name={SPORT_ICONS[t.sports[0]]} size={36} color={colors.accent} />
                    </View>
                  )}
                  <View style={styles.tileInfo}>
                    <Text style={styles.tileName} numberOfLines={1}>
                      {t.name}
                    </Text>
                    <Text style={styles.muted} numberOfLines={1}>
                      {t.sports.map((s) => SPORT_LABELS[s]).join(" · ")}
                    </Text>
                    {rating !== null ? (
                      <View style={styles.ratingRow}>
                        <Stars value={rating} size={11} />
                        <Text style={styles.muted}>{rating.toFixed(1)}</Text>
                      </View>
                    ) : null}
                  </View>
                </PressableScale>
              );
            })}
          </View>
        )}
      </Appear>

      {!owner.is_me ? (
        <Pressable onPress={() => setReporting(true)} style={styles.reportRow} accessibilityLabel="Report this account">
          <MaterialCommunityIcons name="flag-outline" size={15} color={colors.textMuted} />
          <Text style={styles.reportText}>Report {owner.name}</Text>
        </Pressable>
      ) : null}
      {reporting ? <ReportSheet kind="profile" targetId={owner.id} onClose={() => setReporting(false)} /> : null}

      {/* Their posts. */}
      <Appear index={4} style={styles.section}>
        <Text style={styles.sectionTitle}>Posts</Text>
        <UserPosts userId={owner.id} isMe={owner.is_me} />
      </Appear>
    </ScrollView>
  );
}

function Count({ value, label }: { value: number; label: string }) {
  const shown = useCountUp(value, 600, 0);
  return (
    <View style={styles.count}>
      <Text style={styles.countValue}>{shown}</Text>
      <Text style={styles.countLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  reportRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: spacing.sm,
  },
  reportText: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  centre: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
    gap: spacing.sm,
  },
  header: {
    alignItems: "center",
    gap: spacing.sm,
  },
  avatarRing: {
    padding: 4,
    borderRadius: radius.pill,
    borderColor: colors.accent,
    borderWidth: 2,
  },
  name: {
    color: colors.text,
    fontSize: fontSize.xxl,
    fontWeight: "900",
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  rolePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderColor: colors.accent,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingVertical: 2,
    paddingHorizontal: spacing.sm,
  },
  roleText: {
    color: colors.accent,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
  bio: {
    color: colors.text,
    fontSize: fontSize.md,
    textAlign: "center",
    lineHeight: 20,
  },
  counts: {
    flexDirection: "row",
    justifyContent: "space-around",
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingVertical: spacing.lg,
  },
  count: {
    alignItems: "center",
  },
  countValue: {
    color: colors.accent,
    fontSize: fontSize.xxl,
    fontWeight: "900",
  },
  countLabel: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  hosted: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    marginTop: -spacing.sm,
  },
  hostedText: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "700",
  },
  section: {
    gap: spacing.md,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "800",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  tile: {
    width: "48.8%",
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    overflow: "hidden",
  },
  photo: {
    width: "100%",
    aspectRatio: 4 / 3,
  },
  photoIcon: {
    backgroundColor: colors.accentSurface,
    alignItems: "center",
    justifyContent: "center",
  },
  tileInfo: {
    padding: spacing.sm,
    gap: 2,
  },
  tileName: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  muted: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
});
