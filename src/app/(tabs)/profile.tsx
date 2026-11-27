import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { SmallButton } from "@/components/small-button";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";

export default function ProfileScreen() {
  const { session, profile, leaveGuestMode, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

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

  async function handleSignOut() {
    setSigningOut(true);
    await signOut(); // root layout then switches to the welcome screen
  }

  const isOwner = profile?.role === "owner";
  const initial = (profile?.full_name ?? "?").charAt(0).toUpperCase();

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {/* Avatar on the left, name and handle on the right (Instagram-style). */}
      <View style={styles.header}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initial}</Text>
        </View>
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
      </View>

      {profile ? (
        <View style={styles.buttonRow}>
          <SmallButton title="Edit profile" onPress={() => router.push("/edit-profile")} />
        </View>
      ) : null}

      <View style={styles.card}>
        <Row label="Email" value={session.user.email ?? "-"} />
        {!isOwner && profile ? (
          <>
            <Row label="Skill level" value={capitalise(profile.skill_level)} />
            <Row label="Gender" value={capitalise(profile.gender)} last />
          </>
        ) : null}
      </View>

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
  avatar: {
    width: 80,
    height: 80,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: colors.onAccent,
    fontSize: 34,
    fontWeight: "900",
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
  buttonRow: {
    flexDirection: "row",
    gap: spacing.sm,
    alignSelf: "stretch",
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
