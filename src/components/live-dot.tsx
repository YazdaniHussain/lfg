import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

import { colors, fontSize, radius, spacing } from "@/constants/theme";

// "● LIVE" with a ring that keeps pulsing outwards: tells the user these
// numbers update by themselves (Realtime).
export function LiveDot() {
  const pulse = useSharedValue(0);

  useEffect(() => {
    pulse.set(withRepeat(withTiming(1, { duration: 1400 }), -1, false));
  }, [pulse]);

  const ringStyle = useAnimatedStyle(() => ({
    opacity: 0.6 * (1 - pulse.get()),
    transform: [{ scale: 1 + pulse.get() * 1.8 }],
  }));

  return (
    <View style={styles.row}>
      <View style={styles.dotBox}>
        <Animated.View style={[styles.ring, ringStyle]} />
        <View style={styles.dot} />
      </View>
      <Text style={styles.text}>LIVE</Text>
    </View>
  );
}

const DOT = 8;

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  dotBox: {
    width: DOT,
    height: DOT,
    alignItems: "center",
    justifyContent: "center",
  },
  ring: {
    position: "absolute",
    width: DOT,
    height: DOT,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
  },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
  },
  text: {
    color: colors.accent,
    fontSize: fontSize.sm,
    fontWeight: "900",
    letterSpacing: 1.5,
  },
});
