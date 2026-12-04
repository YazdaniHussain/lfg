import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, Stack } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";

import { colors, fontSize, noFocusRing, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { deleteMyAccount } from "@/lib/safety";

const GOES = [
  "Your profile, photo, username and bio",
  "Your posts, stories, comments, likes and follows",
  "Your chats and everything you sent in them (photos, voice notes, files)",
  "Your reviews (the turfs' stars are recalculated)",
  "Owners: your turfs are taken off LFG and your licence files deleted",
];
const STAYS = [
  "Past bookings and payments, without your name (turf owners need them for their accounts)",
  "Groups you were in carry on without you",
];

// Delete my account (Play Store / App Store rule: from inside the app).
// Says plainly what goes and what stays, asks you to type DELETE, then the
// server checks nothing is still running (a game, a refund) and deletes it.
export default function DeleteAccountScreen() {
  const { profile, signOut } = useAuth();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = typed.trim().toUpperCase() === "DELETE";

  async function remove() {
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      await deleteMyAccount();
      await signOut(); // forget it on this phone too (and in Switch account)
      router.replace("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't delete the account.");
      setBusy(false);
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: "Delete account" }} />
      <Animated.View entering={FadeIn.duration(250)} style={styles.head}>
        <MaterialCommunityIcons name="account-remove-outline" size={48} color={colors.danger} />
        <Text style={styles.title}>Delete {profile?.username ? `@${profile.username}` : "your account"}?</Text>
        <Text style={styles.muted}>This can&apos;t be undone. Upcoming games, tournament entries and refunds must be finished first.</Text>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(80).duration(250)} style={styles.card}>
        <Text style={styles.label}>Deleted</Text>
        {GOES.map((t) => (
          <View key={t} style={styles.line}>
            <MaterialCommunityIcons name="close-circle-outline" size={16} color={colors.danger} />
            <Text style={styles.lineText}>{t}</Text>
          </View>
        ))}
        <Text style={[styles.label, styles.space]}>Kept</Text>
        {STAYS.map((t) => (
          <View key={t} style={styles.line}>
            <MaterialCommunityIcons name="check-circle-outline" size={16} color={colors.textMuted} />
            <Text style={styles.lineText}>{t}</Text>
          </View>
        ))}
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(160).duration(250)} style={styles.gap}>
        <Text style={styles.muted}>Type DELETE to confirm</Text>
        <TextInput
          value={typed}
          onChangeText={setTyped}
          autoCapitalize="characters"
          autoCorrect={false}
          placeholder="DELETE"
          placeholderTextColor={colors.textMuted}
          style={[styles.input, noFocusRing]}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Pressable style={[styles.button, !ready && styles.off]} onPress={remove} disabled={!ready || busy}>
          {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>Delete my account</Text>}
        </Pressable>
        <Pressable onPress={() => router.back()} style={styles.cancel} disabled={busy}>
          <Text style={styles.cancelText}>Keep my account</Text>
        </Pressable>
      </Animated.View>
    </ScrollView>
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
  head: {
    alignItems: "center",
    gap: spacing.sm,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "900",
    textAlign: "center",
  },
  muted: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    textAlign: "center",
  },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 6,
  },
  label: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  space: {
    marginTop: spacing.sm,
  },
  line: {
    flexDirection: "row",
    gap: spacing.sm,
    alignItems: "flex-start",
  },
  lineText: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.sm,
  },
  gap: {
    gap: spacing.sm,
  },
  input: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "900",
    letterSpacing: 2,
    textAlign: "center",
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.sm,
    textAlign: "center",
  },
  button: {
    backgroundColor: colors.danger,
    borderRadius: radius.pill,
    paddingVertical: spacing.md,
    alignItems: "center",
  },
  buttonText: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: fontSize.md,
  },
  off: {
    opacity: 0.4,
  },
  cancel: {
    alignItems: "center",
    paddingVertical: spacing.sm,
  },
  cancelText: {
    color: colors.text,
    fontWeight: "800",
  },
});
