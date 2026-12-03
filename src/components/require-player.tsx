import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import { PrimaryButton } from "@/components/form/primary-button";
import { colors, fontSize, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";

type Props = {
  action: string; // e.g. "book this slot"
  children: ReactNode;
  allowOwners?: boolean; // logged-in owners may use it too (profiles, search)
};

// Wrap a screen that needs a logged-in PLAYER. Logged-out users get a
// "Log in" button that brings them straight back here afterwards.
export function RequirePlayer({ action, children, allowOwners }: Props) {
  const { session, profile } = useAuth();

  if (!session) {
    return (
      <View style={styles.box}>
        <MaterialCommunityIcons name="account-lock-outline" size={56} color={colors.accent} />
        <Text style={styles.title}>Log in to {action}</Text>
        <Text style={styles.text}>{allowOwners ? "You need an LFG account." : "You need a player account to book or join games."}</Text>
        {/* back=1: after logging in, go back one screen, to this one. */}
        <PrimaryButton title="Log in" onPress={() => router.push({ pathname: "/login", params: { back: "1" } })} />
      </View>
    );
  }

  if (profile?.role === "owner" && !allowOwners) {
    return (
      <View style={styles.box}>
        <MaterialCommunityIcons name="account-cancel-outline" size={56} color={colors.textMuted} />
        <Text style={styles.title}>Owner accounts can&apos;t {action}</Text>
        <Text style={styles.text}>Use a separate player account to book or join games.</Text>
      </View>
    );
  }

  return <>{children}</>;
}

const styles = StyleSheet.create({
  box: {
    flex: 1,
    backgroundColor: colors.background,
    justifyContent: "center",
    alignItems: "stretch",
    padding: spacing.xl,
    gap: spacing.lg,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.xxl,
    fontWeight: "900",
    textAlign: "center",
  },
  text: {
    color: colors.textMuted,
    fontSize: fontSize.lg,
    textAlign: "center",
  },
});
