import { MaterialCommunityIcons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { colors, fontSize, radius, spacing } from "@/constants/theme";

// "✓ Documents checked": the turf's licence photo matched its details
// (read by the AI, compared by our code in the verify-licence function).
export function DocsCheckedBadge({ small }: { small?: boolean }) {
  return (
    <Animated.View entering={FadeIn.duration(250)} style={[styles.badge, small && styles.small]}>
      <MaterialCommunityIcons name="check-decagram" size={small ? 13 : 16} color={colors.onAccent} />
      <Text style={[styles.text, small && styles.textSmall]}>Documents checked</Text>
    </Animated.View>
  );
}

// Owner screens: the current state of the check, as a coloured pill.
export function DocCheckPill({ status }: { status: "verified" | "mismatch" | "unreadable" | "pending" | "checking" | null }) {
  if (status === "verified") return <DocsCheckedBadge small />;
  const look = {
    mismatch: { icon: "alert-circle-outline", label: "Details don't match", color: colors.danger },
    unreadable: { icon: "image-off-outline", label: "Couldn't read it", color: colors.danger },
    pending: { icon: "clock-outline", label: "Check pending", color: colors.textMuted },
    checking: { icon: "progress-clock", label: "Checking...", color: colors.accent },
  } as const;
  const l = status ? look[status] : ({ icon: "shield-outline", label: "Not checked", color: colors.textMuted } as const);
  return (
    <View style={[styles.pill, { borderColor: l.color }]}>
      <MaterialCommunityIcons name={l.icon} size={13} color={l.color} />
      <Text style={[styles.textSmall, { color: l.color }]}>{l.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: spacing.xs,
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: 4,
    paddingHorizontal: spacing.md,
  },
  small: {
    paddingVertical: 2,
    paddingHorizontal: spacing.sm,
  },
  text: {
    color: colors.onAccent,
    fontSize: fontSize.sm,
    fontWeight: "900",
  },
  textSmall: {
    color: colors.onAccent,
    fontSize: 12,
    fontWeight: "800",
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 4,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingVertical: 2,
    paddingHorizontal: spacing.sm,
  },
});
