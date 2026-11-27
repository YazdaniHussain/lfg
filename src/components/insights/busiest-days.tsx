import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";

import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { WEEKDAY_SHORT } from "@/lib/insights";

type Day = { dow: number; players: number; bookings: number };

// One sideways bar per weekday; the busiest day is lime. Bars slide out
// from the left one after another.
export function BusiestDays({ days }: { days: Day[] }) {
  const max = Math.max(1, ...days.map((d) => d.players));
  const top = days.reduce((best, d) => (d.players > best.players ? d : best), days[0]);

  return (
    <View style={styles.wrap}>
      {days.map((d, i) => (
        <Row key={d.dow} day={d} index={i} share={d.players / max} best={d.players > 0 && d.dow === top?.dow} />
      ))}
    </View>
  );
}

function Row({ day, index, share, best }: { day: Day; index: number; share: number; best: boolean }) {
  const grow = useSharedValue(0);
  useEffect(() => {
    grow.set(withDelay(100 + index * 60, withTiming(share, { duration: 550, easing: Easing.out(Easing.cubic) })));
  }, [share, index, grow]);
  const barStyle = useAnimatedStyle(() => ({ width: `${Math.max(2, grow.get() * 100)}%` }));

  return (
    <View style={styles.row}>
      <Text style={[styles.day, best && styles.bestText]}>{WEEKDAY_SHORT[day.dow - 1]}</Text>
      <View style={styles.track}>
        <Animated.View style={[styles.bar, best && styles.barBest, barStyle]} />
      </View>
      <Text style={[styles.count, best && styles.bestText]}>{day.players}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.sm,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  day: {
    width: 34,
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
  track: {
    flex: 1,
    height: 12,
  },
  bar: {
    height: "100%",
    borderRadius: radius.pill,
    backgroundColor: colors.border,
  },
  barBest: {
    backgroundColor: colors.accent,
  },
  count: {
    width: 36,
    textAlign: "right",
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: "800",
  },
  bestText: {
    color: colors.accent,
  },
});
