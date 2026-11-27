import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";

import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { useCountUp } from "@/lib/use-count-up";

// "62%" with a lime bar that fills to that point.
export function OccupancyBar({ booked, total }: { booked: number; total: number }) {
  const percent = total > 0 ? Math.round((booked / total) * 100) : 0;
  const shown = useCountUp(percent, 800, 0);
  const [width, setWidth] = useState(0);
  const fill = useSharedValue(0);

  useEffect(() => {
    fill.set(withDelay(200, withTiming(percent / 100, { duration: 800, easing: Easing.out(Easing.cubic) })));
  }, [percent, fill]);

  const fillStyle = useAnimatedStyle(() => ({ width: fill.get() * width }));

  return (
    <View style={styles.wrap}>
      <View style={styles.numbers}>
        <Text style={styles.percent}>{shown}%</Text>
        <Text style={styles.detail}>
          {booked} of {total} hours booked
        </Text>
      </View>
      <View style={styles.track} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <Animated.View style={[styles.fill, fillStyle]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.sm,
  },
  numbers: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
  },
  percent: {
    color: colors.accent,
    fontSize: 40,
    fontWeight: "900",
  },
  detail: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  track: {
    height: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
  },
});
