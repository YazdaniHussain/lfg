import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { colors, fontSize, radius, spacing } from "@/constants/theme";

// "Step 2 of 5 · Location" with a lime bar that glides forward (or back).
export function ProgressBar({ step, labels }: { step: number; labels: string[] }) {
  const fill = useSharedValue((step + 1) / labels.length);

  useEffect(() => {
    fill.set(withTiming((step + 1) / labels.length, { duration: 350, easing: Easing.out(Easing.cubic) }));
  }, [step, labels.length, fill]);

  const barStyle = useAnimatedStyle(() => ({ width: `${fill.get() * 100}%` }));

  return (
    <View style={styles.wrapper}>
      <View style={styles.textRow}>
        <Text style={styles.stepText}>
          Step {step + 1} of {labels.length}
        </Text>
        <Text style={styles.label}>{labels[step]}</Text>
      </View>
      <View style={styles.track}>
        <Animated.View style={[styles.bar, barStyle]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.sm,
  },
  textRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  stepText: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "700",
    letterSpacing: 1,
  },
  label: {
    color: colors.accent,
    fontSize: fontSize.sm,
    fontWeight: "800",
  },
  track: {
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
    overflow: "hidden",
  },
  bar: {
    height: "100%",
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
  },
});
