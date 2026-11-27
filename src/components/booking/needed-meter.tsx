import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";

import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { confirmDeadline } from "@/lib/pricing";
import { formatClock } from "@/lib/time";

type Props = {
  count: number; // players in the game (including the ones you're about to book)
  needed: number; // players the game needs to go ahead
  startsAt: string;
  showRule?: boolean; // the "or it's called off" line (on the booking screen)
};

// "5 / 8 players": one small pill per player needed. Pills light up lime one
// after another; once the game has enough players it says "Game on".
export function NeededMeter({ count, needed, startsAt, showRule = true }: Props) {
  const enough = count >= needed;
  const deadline = formatClock(confirmDeadline(startsAt));

  return (
    <View style={[styles.box, enough && styles.boxOn]}>
      <View style={styles.top}>
        <Text style={styles.count}>
          <Text style={styles.countBig}>{Math.min(count, needed)}</Text> / {needed} players
        </Text>
        {enough ? (
          <View style={styles.onBadge}>
            <MaterialCommunityIcons name="check-circle" size={14} color={colors.onAccent} />
            <Text style={styles.onText}>Game on</Text>
          </View>
        ) : (
          <Text style={styles.by}>needed by {deadline}</Text>
        )}
      </View>

      <View style={styles.pills}>
        {Array.from({ length: needed }, (_, i) => (
          <Pill key={i} index={i} filled={i < count} />
        ))}
      </View>

      {showRule ? (
        <Text style={styles.rule}>
          {enough
            ? "Enough players: this game goes ahead, and it can be made private."
            : `If it doesn't reach ${needed} players by ${deadline}, it's called off and everyone gets a full refund.`}
        </Text>
      ) : null}
    </View>
  );
}

function Pill({ index, filled }: { index: number; filled: boolean }) {
  const fill = useSharedValue(0);
  useEffect(() => {
    // Each pill waits a moment longer than the one before: a quick left-to-right sweep.
    fill.set(withDelay(index * 35, withTiming(filled ? 1 : 0, { duration: 260, easing: Easing.out(Easing.cubic) })));
  }, [filled, index, fill]);
  const style = useAnimatedStyle(() => ({ opacity: fill.get(), transform: [{ scaleY: 0.5 + 0.5 * fill.get() }] }));

  return (
    <View style={styles.pillTrack}>
      <Animated.View style={[styles.pillFill, style]} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: spacing.sm,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  boxOn: {
    borderColor: colors.accent,
  },
  top: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  count: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    fontWeight: "700",
  },
  countBig: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "900",
  },
  by: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  onBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: 2,
    paddingHorizontal: spacing.sm,
  },
  onText: {
    color: colors.onAccent,
    fontSize: fontSize.sm,
    fontWeight: "900",
  },
  pills: {
    flexDirection: "row",
    gap: 3,
  },
  pillTrack: {
    flex: 1,
    height: 10,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
    overflow: "hidden",
  },
  pillFill: {
    flex: 1,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
  },
  rule: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
});
