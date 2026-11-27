import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { SKILL_LABELS, slotStatus, type Slot } from "@/lib/slots";
import { formatTimeRange } from "@/lib/time";

type Props = {
  slot: Slot;
  cap: number; // max_players + max_extra_players
};

export function SlotRow({ slot, cap }: Props) {
  const status = slotStatus(slot, cap);
  const time = formatTimeRange(slot.starts_at, slot.ends_at);

  function handlePress() {
    if (status.kind === "available") {
      router.push({ pathname: "/book/[slotId]", params: { slotId: slot.id } });
    } else if (status.kind === "open") {
      router.push({ pathname: "/join/[slotId]", params: { slotId: slot.id } });
    }
  }

  const isBooked = status.kind === "booked";

  return (
    <Pressable
      onPress={handlePress}
      disabled={isBooked}
      style={({ pressed }) => [styles.row, isBooked && styles.rowBooked, pressed && styles.pressed]}
    >
      <Text style={[styles.time, isBooked && styles.mutedText]}>{time}</Text>

      {status.kind === "available" && (
        <View style={[styles.badge, styles.badgeAvailable]}>
          <Text style={styles.badgeAvailableText}>Available</Text>
        </View>
      )}

      {status.kind === "open" && (
        <View style={styles.openInfo}>
          <Text style={styles.spotsLeft}>
            {status.spotsLeft} {status.spotsLeft === 1 ? "spot" : "spots"} left
          </Text>
          <Text style={styles.skill}>{SKILL_LABELS[status.skill]}</Text>
        </View>
      )}

      {isBooked && (
        <View style={styles.bookedInfo}>
          <MaterialCommunityIcons name="lock" size={14} color={colors.textMuted} />
          <Text style={styles.mutedText}>Booked</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  rowBooked: {
    opacity: 0.5,
  },
  pressed: {
    opacity: 0.7,
  },
  time: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "700",
  },
  badge: {
    borderRadius: radius.pill,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  badgeAvailable: {
    backgroundColor: colors.accent,
  },
  badgeAvailableText: {
    color: colors.onAccent,
    fontSize: fontSize.sm,
    fontWeight: "800",
  },
  openInfo: {
    alignItems: "flex-end",
  },
  spotsLeft: {
    color: colors.accent,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  skill: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  bookedInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  mutedText: {
    color: colors.textMuted,
    fontSize: fontSize.md,
  },
});
