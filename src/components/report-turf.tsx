import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, FadeIn, FadeInDown } from "react-native-reanimated";

import { PrimaryButton } from "@/components/form/primary-button";
import { SegmentedControl } from "@/components/form/segmented-control";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { reportTurf, type ReportReason } from "@/lib/owner";

const REASONS: { value: ReportReason; label: string }[] = [
  { value: "fake", label: "Fake" },
  { value: "wrong_location", label: "Wrong place" },
  { value: "closed", label: "Closed" },
  { value: "other", label: "Other" },
];

// A quiet "Report this turf" link at the bottom of the turf page. Tapping it
// opens a small panel; 3 reports from different players hide the turf.
export function ReportTurf({ turfId }: { turfId: string }) {
  const { session, profile } = useAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (profile?.role === "owner") return null; // owners don't report turfs

  async function send() {
    if (!reason) {
      setError("Pick a reason.");
      return;
    }
    setSending(true);
    setError(null);
    try {
      const outcome = await reportTurf(turfId, reason);
      setResult(
        outcome === "hidden"
          ? "Thanks. After several reports this turf is now hidden from players."
          : "Thanks. We've recorded your report."
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't send the report.");
    } finally {
      setSending(false);
    }
  }

  if (result) {
    return (
      <Animated.View entering={FadeIn.duration(250)} style={styles.done}>
        <MaterialCommunityIcons name="check-circle-outline" size={18} color={colors.accent} />
        <Text style={styles.doneText}>{result}</Text>
      </Animated.View>
    );
  }

  if (!open) {
    return (
      <Pressable style={styles.link} onPress={() => setOpen(true)}>
        <MaterialCommunityIcons name="flag-outline" size={16} color={colors.textMuted} />
        <Text style={styles.linkText}>Report this turf</Text>
      </Pressable>
    );
  }

  return (
    <Animated.View
      entering={FadeInDown.duration(260).easing(Easing.out(Easing.cubic))}
      style={styles.panel}
    >
      <Text style={styles.title}>What&apos;s wrong with this turf?</Text>
      {session ? (
        <>
          <SegmentedControl options={REASONS} value={reason} onChange={setReason} />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={styles.buttons}>
            <View style={styles.flex1}>
              <PrimaryButton title="Cancel" variant="outline" onPress={() => setOpen(false)} />
            </View>
            <View style={styles.flex1}>
              <PrimaryButton title="Send report" onPress={send} loading={sending} />
            </View>
          </View>
        </>
      ) : (
        <PrimaryButton title="Log in to report" onPress={() => router.push("/login")} />
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  link: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    paddingVertical: spacing.md,
  },
  linkText: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    textDecorationLine: "underline",
  },
  panel: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "800",
  },
  buttons: {
    flexDirection: "row",
    gap: spacing.md,
  },
  flex1: {
    flex: 1,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.sm,
  },
  done: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    paddingVertical: spacing.md,
  },
  doneText: {
    flexShrink: 1,
    color: colors.textMuted,
    fontSize: fontSize.md,
  },
});
