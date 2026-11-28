import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { router, useFocusEffect, useNavigation } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { Appear } from "@/components/appear";
import { Avatar } from "@/components/avatar";
import { HeaderActions } from "@/components/header-actions";
import { PressableScale } from "@/components/pressable-scale";
import { ProfileMenu } from "@/components/profile-menu";
import { ProfilePhotos } from "@/components/reviews/profile-photos";
import { SmallButton } from "@/components/small-button";
import { StatsCard } from "@/components/stats/stats-card";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { fetchPublicProfile, type ProfilePhoto } from "@/lib/profiles";
import { fetchMyStats, setShowUsername, uploadAvatar, type MyStats } from "@/lib/stats";

export default function ProfileScreen() {
  const { session, profile, leaveGuestMode, signOut, refreshProfile } = useAuth();
  const navigation = useNavigation();
  const [signingOut, setSigningOut] = useState(false);
  const [stats, setStats] = useState<MyStats | null>(null);
  const [follow, setFollow] = useState<{ followers: number; following: number } | null>(null);
  const [photos, setPhotos] = useState<ProfilePhoto[] | null>(null); // your review photos (grid below)
  const [uploading, setUploading] = useState(false);
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const isOwner = profile?.role === "owner";
  const username = profile?.username ?? null;

  // Top-right on this tab: search, bell and the ☰ menu.
  useEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <HeaderActions showSearch={!isOwner} onMenu={session ? () => setMenuOpen(true) : undefined} />
      ),
    });
  }, [navigation, isOwner, session]);

  // Fresh stats and follower counts every time the tab comes into view.
  useFocusEffect(
    useCallback(() => {
      if (!session || isOwner) return;
      fetchMyStats()
        .then(setStats)
        .catch(() => setStats(null));
      if (username) {
        fetchPublicProfile(username)
          .then((p) => {
            setFollow(p ? { followers: p.followers ?? 0, following: p.following ?? 0 } : null);
            setPhotos(p?.photos ?? []);
          })
          .catch(() => setFollow(null));
      }
    }, [session, isOwner, username])
  );

  // Guest (browsing without an account)
  if (!session) {
    return (
      <View style={styles.guest}>
        <MaterialCommunityIcons name="account-circle-outline" size={64} color={colors.textMuted} />
        <Text style={styles.guestTitle}>You&apos;re browsing as a guest</Text>
        <Text style={styles.guestText}>Log in or create an account to book and join games.</Text>
        <View style={styles.buttonRow}>
          <SmallButton title="Log in" accent onPress={() => router.push("/login")} />
          {/* Leaving guest mode makes the root layout show the welcome screen. */}
          <SmallButton title="Create account" onPress={leaveGuestMode} />
        </View>
      </View>
    );
  }
  const userId = session.user.id;

  async function handleSignOut() {
    setSigningOut(true);
    await signOut(); // root layout then switches to the welcome screen
  }

  async function changeAvatar() {
    setMessage(null);
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true, // square crop on phones
      aspect: [1, 1],
      quality: 0.7,
    });
    if (result.canceled) return;
    setUploading(true);
    try {
      await uploadAvatar(userId, result.assets[0], profile?.avatar_path ?? null);
      await refreshProfile();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Couldn't change the photo.");
    } finally {
      setUploading(false);
    }
  }

  async function setPrivate(isPrivate: boolean) {
    setSavingPrivacy(true);
    setMessage(null);
    try {
      await setShowUsername(userId, !isPrivate);
      await refreshProfile();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Couldn't save that.");
    } finally {
      setSavingPrivacy(false);
    }
  }

  const openList = (kind: "followers" | "following") =>
    username ? () => router.push({ pathname: "/follows/[username]", params: { username, kind } }) : undefined;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {/* One row: photo (tap to change), then games / followers / following. */}
      <Appear index={0} style={styles.top}>
        <PressableScale onPress={changeAvatar} disabled={uploading} accessibilityLabel="Change profile photo">
          <Avatar path={profile?.avatar_path ?? null} name={profile?.full_name ?? "?"} size={84} />
          <View style={styles.cameraBadge}>
            {uploading ? (
              <ActivityIndicator size="small" color={colors.onAccent} />
            ) : (
              <MaterialCommunityIcons name="camera" size={14} color={colors.onAccent} />
            )}
          </View>
        </PressableScale>

        {isOwner ? (
          <View style={styles.ownerText}>
            <Text style={styles.name} numberOfLines={1}>
              {profile?.full_name ?? "Profile"}
            </Text>
            {/* Owners are known by their phone (only they see it). */}
            <Text style={styles.handle}>{profile?.phone}</Text>
          </View>
        ) : (
          <View style={styles.counts}>
            <Count value={stats?.games_played} label="Games" />
            <Count value={follow?.followers} label="Followers" onPress={openList("followers")} />
            <Count value={follow?.following} label="Following" onPress={openList("following")} />
          </View>
        )}
      </Appear>

      {/* Name, @username + role, bio: compact, under the row. */}
      <Appear index={1} style={styles.about}>
        {!isOwner ? (
          <Text style={styles.name} numberOfLines={1}>
            {profile?.full_name ?? "Profile not found"}
          </Text>
        ) : null}
        <View style={styles.handleRow}>
          {!isOwner ? <Text style={styles.handle}>@{username}</Text> : null}
          <View style={styles.rolePill}>
            <Text style={styles.roleText}>{isOwner ? "Turf owner" : "Player"}</Text>
          </View>
          {!isOwner && profile && !profile.is_public ? (
            <MaterialCommunityIcons name="lock-outline" size={14} color={colors.textMuted} />
          ) : null}
        </View>
        {profile?.bio ? <Text style={styles.bio}>{profile.bio}</Text> : null}
      </Appear>

      {/* Players: the stats card (games, hours, favourite turf, streak). */}
      {!isOwner ? (
        stats ? (
          <StatsCard stats={stats} />
        ) : (
          <ActivityIndicator color={colors.accent} style={styles.spinner} />
        )
      ) : null}

      {/* Players: your turf photos from reviews, right here (tap to view or delete). */}
      {!isOwner && username && photos ? (
        // key: after a refresh the grid starts from the fresh list.
        <ProfilePhotos key={photos.map((ph) => ph.path).join(",")} photos={photos} isMe username={username} />
      ) : null}

      {message ? <Text style={styles.message}>{message}</Text> : null}

      <ProfileMenu
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        isOwner={isOwner}
        isPrivate={!(profile?.is_public ?? true)}
        savingPrivacy={savingPrivacy}
        signingOut={signingOut}
        onEditProfile={() => router.push("/edit-profile")}
        onViewProfile={() => username && router.push({ pathname: "/u/[username]", params: { username } })}
        onStatsSticker={() => router.push({ pathname: "/sticker", params: { kind: "stats" } })}
        onTogglePrivate={setPrivate}
        onSignOut={handleSignOut}
      />
    </ScrollView>
  );
}

// A big number with a label; tappable when it opens a list.
function Count({ value, label, onPress }: { value: number | undefined; label: string; onPress?: () => void }) {
  return (
    <PressableScale style={styles.count} onPress={onPress} disabled={!onPress}>
      <Animated.Text key={String(value)} entering={FadeIn.duration(220)} style={styles.countValue}>
        {value ?? "–"}
      </Animated.Text>
      <Text style={styles.countLabel}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  top: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.lg,
  },
  cameraBadge: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 28,
    height: 28,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    borderColor: colors.background,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  counts: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "space-around",
  },
  count: {
    alignItems: "center",
    minWidth: 64,
  },
  countValue: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "900",
  },
  countLabel: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  ownerText: {
    flex: 1,
    gap: 2,
  },
  about: {
    gap: spacing.xs,
    marginTop: -spacing.sm,
  },
  name: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "800",
  },
  handleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  handle: {
    color: colors.textMuted,
    fontSize: fontSize.md,
  },
  rolePill: {
    borderColor: colors.accent,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingVertical: 1,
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
    lineHeight: 20,
  },
  buttonRow: {
    flexDirection: "row",
    gap: spacing.sm,
    alignSelf: "stretch",
  },
  spinner: {
    marginVertical: spacing.xl,
  },
  message: {
    color: colors.danger,
    fontSize: fontSize.md,
    textAlign: "center",
  },
  guest: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
    gap: spacing.md,
  },
  guestTitle: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "800",
  },
  guestText: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    textAlign: "center",
  },
});
