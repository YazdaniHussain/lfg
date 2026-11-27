import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";

import { colors, fontSize, radius, spacing } from "@/constants/theme";

const CHART_HEIGHT = 90;

// Games per month as bars drawn with plain Views (no chart library).
// Each bar grows up from the bottom, one after another.
export function MonthBars({ months }: { months: { month: string; games: number }[] }) {
  const max = Math.max(1, ...months.map((m) => m.games));
  const lastIndex = months.length - 1;

  return (
    <View style={styles.row}>
      {months.map((m, i) => (
        <Bar key={m.month} index={i} label={m.month} games={m.games} share={m.games / max} current={i === lastIndex} />
      ))}
    </View>
  );
}

function Bar({
  index,
  label,
  games,
  share,
  current,
}: {
  index: number;
  label: string;
  games: number;
  share: number; // 0..1 of the tallest month
  current: boolean;
}) {
  const grow = useSharedValue(0);

  useEffect(() => {
    grow.set(withDelay(150 + index * 70, withTiming(share, { duration: 550, easing: Easing.out(Easing.cubic) })));
  }, [share, index, grow]);

  const barStyle = useAnimatedStyle(() => ({ height: Math.max(4, grow.get() * CHART_HEIGHT) }));

  return (
    <View style={styles.column}>
      <Text style={[styles.count, games === 0 && styles.countZero]}>{games}</Text>
      <View style={styles.track}>
        <Animated.View style={[styles.bar, current ? styles.barCurrent : null, barStyle]} />
      </View>
      <Text style={[styles.label, current && styles.labelCurrent]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: spacing.sm,
  },
  column: {
    flex: 1,
    alignItems: "center",
    gap: spacing.xs,
  },
  track: {
    height: CHART_HEIGHT,
    width: "100%",
    justifyContent: "flex-end",
  },
  bar: {
    width: "100%",
    borderRadius: radius.sm,
    backgroundColor: colors.border,
  },
  barCurrent: {
    backgroundColor: colors.accent,
  },
  count: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: "800",
  },
  countZero: {
    color: colors.textMuted,
  },
  label: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  labelCurrent: {
    color: colors.accent,
    fontWeight: "800",
  },
});
