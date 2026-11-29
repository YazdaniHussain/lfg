import { useEffect } from "react";
import { StyleSheet, View, type DimensionValue, type ViewStyle } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";

import { colors, radius, spacing } from "@/constants/theme";

// Grey placeholder shapes shown while a screen loads, in the layout of the
// real content, so the page doesn't jump when the data arrives. They pulse
// gently (a calm, timed fade in and out; no springs).
function useSkeletonPulse() {
  const opacity = useSharedValue(0.45);
  useEffect(() => {
    opacity.set(withRepeat(withTiming(0.9, { duration: 800, easing: Easing.inOut(Easing.quad) }), -1, true));
  }, [opacity]);
  return useAnimatedStyle(() => ({ opacity: opacity.get() }));
}

export function SkeletonBlock({ width = "100%", height, round, style }: {
  width?: DimensionValue;
  height: number;
  round?: boolean;
  style?: ViewStyle;
}) {
  return <View style={[styles.block, { width, height, borderRadius: round ? height / 2 : radius.md }, style]} />;
}

// Home: the 2-column grid of turf tiles.
export function SkeletonGrid({ count = 6 }: { count?: number }) {
  const pulse = useSkeletonPulse();
  return (
    <Animated.View style={[styles.grid, pulse]}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={styles.tile}>
          <SkeletonBlock height={96} />
          <SkeletonBlock width="80%" height={14} />
          <SkeletonBlock width="50%" height={12} />
        </View>
      ))}
    </Animated.View>
  );
}

// Lists (My games, My turfs, notifications, tournaments): rows of cards.
export function SkeletonList({ count = 5, thumb = true }: { count?: number; thumb?: boolean }) {
  const pulse = useSkeletonPulse();
  return (
    <Animated.View style={[styles.list, pulse]}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={styles.row}>
          {thumb ? <SkeletonBlock width={56} height={56} /> : null}
          <View style={styles.rowText}>
            <SkeletonBlock width="70%" height={16} />
            <SkeletonBlock width="45%" height={12} />
          </View>
        </View>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  block: {
    backgroundColor: colors.border,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  tile: {
    width: "47%",
    flexGrow: 1,
    gap: spacing.sm,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.sm,
  },
  list: {
    gap: spacing.md,
    padding: spacing.lg,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  rowText: {
    flex: 1,
    gap: spacing.sm,
  },
});
