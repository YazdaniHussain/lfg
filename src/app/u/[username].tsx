import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { Appear } from "@/components/appear";
import { Avatar } from "@/components/avatar";
import { FollowBar } from "@/components/follow-bar";
import { MessageButton } from "@/components/chat/chat-buttons";
import { SmallButton } from "@/components/small-button";
import { StatsCard } from "@/components/stats/stats-card";
import { RequirePlayer } from "@/components/require-player";
import { IconTabs, UserPosts } from "@/components/feed/posts-section";
import { StoryRing, useStoryRing } from "@/components/stories/story-ring";
import { ProfilePhotos } from "@/components/reviews/profile-photos";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { fetchPublicProfile, type PublicProfile } from "@/lib/profiles";
import { ReportSheet } from "@/components/report-sheet";

const AVATAR = 96;

// A player's profile page. Public: stats + bio. Private: just "private".
export default function ProfilePageScreen() {
  const { username } = useLocalSearchParams<{ username: string }>();
  return (
    <RequirePlayer action="view profiles" allowOwners>
      <ProfilePage username={username} />
    </RequirePlayer>
  );
}

function ProfilePage({ username }: { username: string }) {
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const story = useStoryRing({ username }); // their story, if I may watch it
  const [grid, setGrid] = useState<"posts" | "photos">("posts");
  const [reporting, setReporting] = useState(false);

  useEffect(() => {
    fetchPublicProfile(username)
      .then(setProfile)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [username]);

  if (loading) {
    return <ActivityIndicator style={styles.centre} size="large" color={colors.accent} />;
  }
  if (!profile) {
    return (
      <View style={styles.centre}>
        <MaterialCommunityIcons name="account-question-outline" size={56} color={colors.textMuted} />
        <Text style={styles.muted}>{error ?? `No player called @${username}.`}</Text>
      </View>
    );
  }

  const hidden = profile.is_private && !profile.is_me; // private and not you: show nothing else

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: `@${profile.username}` }} />

      <View style={styles.header}>
        <StoryRing row={story} size={AVATAR + 20}>
          <HaloAvatar profile={profile} />
        </StoryRing>
        <Appear index={1} style={styles.headerText}>
          <Text style={styles.username}>@{profile.username}</Text>
          {profile.member_since ? <Text style={styles.muted}>On LFG since {profile.member_since}</Text> : null}
          {profile.is_private ? (
            <View style={styles.privatePill}>
              <MaterialCommunityIcons name="lock-outline" size={12} color={colors.textMuted} />
              <Text style={styles.privatePillText}>Private account</Text>
            </View>
          ) : null}
        </Appear>
        {profile.bio && !hidden ? (
          <Appear index={2}>
            <Text style={styles.bio}>{profile.bio}</Text>
          </Appear>
        ) : null}
        {/* Followers / following + Follow button. */}
        <Appear index={2} style={styles.followBox}>
          <FollowBar
            username={profile.username}
            followers={profile.followers ?? 0}
            following={profile.following ?? 0}
            iFollow={profile.i_follow ?? false}
            isMe={profile.is_me}
            listsHidden={hidden}
          />
          {/* Chat with them (a request if they don't follow you, like Instagram). */}
          {!profile.is_me ? <MessageButton to={{ username: profile.username }} /> : null}
        </Appear>
      </View>

      {profile.is_me ? (
        <Appear index={2} style={styles.meRow}>
          <Text style={styles.muted}>
            {profile.is_private ? 'Only you see this. Others see "This account is private".' : "This is how other players see you."}
          </Text>
          <SmallButton title="Edit profile" onPress={() => router.push("/edit-profile")} />
        </Appear>
      ) : null}

      {hidden ? (
        <Appear index={2} style={styles.privateCard}>
          <MaterialCommunityIcons name="lock" size={36} color={colors.textMuted} />
          <Text style={styles.privateTitle}>This account is private</Text>
          <Text style={styles.muted}>@{profile.username} keeps their games and stats to themselves.</Text>
        </Appear>
      ) : profile.stats ? (
        <StatsCard stats={profile.stats} aboutSomeoneElse={!profile.is_me} />
      ) : null}

      {/* Posts | Turf photos. A private account's posts: only for its followers. */}
      {!hidden || profile.i_follow ? (
        <IconTabs
          value={grid}
          onChange={setGrid}
          options={[
            { value: "posts", icon: "grid", label: "Posts" },
            { value: "photos", icon: "star-outline", label: "Turf photos" },
          ]}
        />
      ) : null}
      {grid === "posts" && (!hidden || profile.i_follow) ? <UserPosts username={profile.username} isMe={profile.is_me} /> : null}
      {/* Turf photos from this player's reviews, each tagged with its turf. */}
      {!profile.is_me ? (
        <Pressable onPress={() => setReporting(true)} style={styles.reportRow} accessibilityLabel="Report this account">
          <MaterialCommunityIcons name="flag-outline" size={15} color={colors.textMuted} />
          <Text style={styles.reportText}>Report @{profile.username}</Text>
        </Pressable>
      ) : null}
      {reporting ? <ReportSheet kind="profile" username={profile.username} onClose={() => setReporting(false)} /> : null}
      {grid === "photos" && !hidden && profile.photos ? (
        <ProfilePhotos photos={profile.photos} isMe={profile.is_me} username={profile.username} />
      ) : null}
    </ScrollView>
  );
}

// The avatar with a lime ring that grows out around it when the page opens.
function HaloAvatar({ profile }: { profile: PublicProfile }) {
  const ring = useSharedValue(0);

  useEffect(() => {
    ring.set(withTiming(1, { duration: 650, easing: Easing.out(Easing.cubic) }));
  }, [ring]);

  const ringStyle = useAnimatedStyle(() => ({
    opacity: ring.get(),
    transform: [{ scale: 0.7 + 0.3 * ring.get() }],
  }));
  const avatarStyle = useAnimatedStyle(() => ({
    opacity: 0.3 + 0.7 * ring.get(),
    transform: [{ scale: 0.9 + 0.1 * ring.get() }],
  }));

  return (
    <View style={styles.haloBox}>
      <Animated.View style={[styles.halo, ringStyle]} />
      <Animated.View style={avatarStyle}>
        <Avatar path={profile.avatar_path} name={profile.username} size={AVATAR} />
      </Animated.View>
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
    gap: spacing.md,
    paddingTop: spacing.md,
  },
  haloBox: {
    width: AVATAR + 20,
    height: AVATAR + 20,
    alignItems: "center",
    justifyContent: "center",
  },
  halo: {
    position: "absolute",
    width: AVATAR + 20,
    height: AVATAR + 20,
    borderRadius: (AVATAR + 20) / 2,
    borderWidth: 3,
    borderColor: colors.accent,
  },
  headerText: {
    alignItems: "center",
    gap: 4,
  },
  username: {
    color: colors.text,
    fontSize: fontSize.xxl,
    fontWeight: "900",
  },
  privatePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingVertical: 2,
    paddingHorizontal: spacing.sm,
    marginTop: spacing.xs,
  },
  privatePillText: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
  bio: {
    color: colors.text,
    fontSize: fontSize.md,
    textAlign: "center",
    lineHeight: 20,
  },
  followBox: {
    alignSelf: "stretch",
  },
  meRow: {
    gap: spacing.sm,
    alignItems: "stretch",
  },
  privateCard: {
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.xl,
  },
  privateTitle: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "800",
  },
  muted: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    textAlign: "center",
  },
});
