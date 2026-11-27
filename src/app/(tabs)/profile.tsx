import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";

import { Appear } from "@/components/appear";
import { Avatar } from "@/components/avatar";
import { PressableScale } from "@/components/pressable-scale";
import { SmallButton } from "@/components/small-button";
import { StatsCard } from "@/components/stats/stats-card";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { fetchMyStats, setShowUsername, uploadAvatar, type MyStats } from "@/lib/stats";

export default function ProfileScreen() {
  const { session, profile, leaveGuestMode, signOut, refreshProfile } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [stats, setStats] = useState<MyStats | null>(null);
  const [uploading, setUploading] = useState(false);
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const isOwner = profile?.role === "owner";

  // Fresh stats every time the tab comes into view (after playing, joining...).
  useFocusEffect(
    useCallback(() => {
      if (!session || isOwner) return;
      fetchMyStats()
        .then(setStats)
        .catch(() => setStats(null));
    }, [session, isOwner])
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

  async function toggleShowUsername(show: boolean) {
    setSavingPrivacy(true);
    setMessage(null);
    try {
      await setShowUsername(userId, show);
      await refreshProfile();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Couldn't save that.");
    } finally {
      setSavingPrivacy(false);
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {/* Avatar on the left (tap to change), name and handle on the right. */}
      <Appear index={0} style={styles.header}>
        <PressableScale onPress={changeAvatar} disabled={uploading} accessibilityLabel="Change profile photo">
          <Avatar path={profile?.avatar_path ?? null} name={profile?.full_name ?? "?"} size={80} />
          <View style={styles.cameraBadge}>
            {uploading ? (
              <ActivityIndicator size="small" color={colors.onAccent} />
            ) : (
              <MaterialCommunityIcons name="camera" size={14} color={colors.onAccent} />
            )}
          </View>
        </PressableScale>
        <View style={styles.headerText}>
          <Text style={styles.name} numberOfLines={1}>
            {profile?.full_name ?? "Profile not found"}
          </Text>
          {/* Players are known by username; owners by their phone (only they see it). */}
          <Text style={styles.handle} numberOfLines={1}>
            {isOwner ? profile?.phone : `@${profile?.username}`}
          </Text>
          <View style={styles.rolePill}>
            <Text style={styles.roleText}>{isOwner ? "Turf owner" : "Player"}</Text>
          </View>
        </View>
      </Appear>

      {profile?.bio ? <Text style={styles.bio}>{profile.bio}</Text> : null}

      {profile ? (
        <View style={styles.buttonRow}>
          <SmallButton title="Edit profile" onPress={() => router.push("/edit-profile")} />
          {!isOwner && profile.username ? (
            <SmallButton
              title="View my profile"
              onPress={() => router.push({ pathname: "/u/[username]", params: { username: profile.username! } })}
            />
          ) : null}
        </View>
      ) : null}
      {!isOwner ? (
        <View style={styles.buttonRow}>
          <SmallButton title="Find players" onPress={() => router.push("/search")} />
          <SmallButton
            title="Stats sticker"
            accent
            onPress={() => router.push({ pathname: "/sticker", params: { kind: "stats" } })}
          />
        </View>
      ) : null}

      {/* Players: the stats card. */}
      {!isOwner ? (
        stats ? (
          <StatsCard stats={stats} />
        ) : (
          <ActivityIndicator color={colors.accent} style={styles.spinner} />
        )
      ) : null}

      {/* Players: one switch for the profile page and Who's playing. */}
      {!isOwner && profile ? (
        <Appear index={5} style={styles.switchRow}>
          <View style={styles.switchText}>
            <Text style={styles.switchTitle}>Private account</Text>
            <Text style={styles.switchHint}>
              {profile.is_public
                ? "Anyone on LFG can see your profile and stats."
                : "Others only see your username and \"This account is private\". In games you show as \"Private player\"."}
            </Text>
          </View>
          <Switch
            value={!profile.is_public}
            onValueChange={(isPrivate) => toggleShowUsername(!isPrivate)}
            disabled={savingPrivacy}
            trackColor={{ false: colors.border, true: colors.accent }}
            thumbColor={colors.text}
          />
        </Appear>
      ) : null}

      <View style={styles.card}>
        <Row label="Email" value={session.user.email ?? "-"} last={isOwner || !profile} />
        {!isOwner && profile ? <Row label="Gender" value={capitalise(profile.gender)} last /> : null}
      </View>

      {message ? <Text style={styles.message}>{message}</Text> : null}

      {/* Small and out of the way, like the log out item in an app's settings. */}
      <Pressable onPress={handleSignOut} disabled={signingOut} style={styles.logoutRow}>
        {signingOut ? (
          <ActivityIndicator size="small" color={colors.danger} />
        ) : (
          <MaterialCommunityIcons name="logout" size={18} color={colors.danger} />
        )}
        <Text style={styles.logoutText}>Log out</Text>
      </Pressable>
    </ScrollView>
  );
}

function Row({ label, value, last }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.row, last && styles.rowLast]}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

function capitalise(text: string | null): string {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : "-";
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
  header: {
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
  headerText: {
    flex: 1,
    gap: 2,
    alignItems: "flex-start",
  },
  name: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "800",
  },
  handle: {
    color: colors.textMuted,
    fontSize: fontSize.md,
  },
  rolePill: {
    marginTop: spacing.xs,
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
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  switchText: {
    flex: 1,
    gap: 2,
  },
  switchTitle: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "700",
  },
  switchHint: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: spacing.md,
    borderBottomColor: colors.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: spacing.md,
  },
  rowLast: {
    borderBottomWidth: 0,
  },
  rowLabel: {
    color: colors.textMuted,
    fontSize: fontSize.md,
  },
  rowValue: {
    flexShrink: 1,
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "600",
    textAlign: "right",
  },
  message: {
    color: colors.danger,
    fontSize: fontSize.md,
    textAlign: "center",
  },
  logoutRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  logoutText: {
    color: colors.danger,
    fontSize: fontSize.md,
    fontWeight: "600",
  },
  guest: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
    gap: spacing.sm,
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
    marginBottom: spacing.md,
  },
});
