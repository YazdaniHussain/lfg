import { useEffect } from "react";
import { StyleSheet, Text } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { colors, fontSize, radius } from "@/constants/theme";

// A red "CANCELLED" rubber stamp pressed onto the ticket: it lands from a
// little bigger to its size while fading in (timed, no bounce).
export function CancelledStamp({ animate }: { animate: boolean }) {
  const progress = useSharedValue(animate ? 0 : 1);

  useEffect(() => {
    if (animate) progress.set(withTiming(1, { duration: 380, easing: Easing.out(Easing.cubic) }));
  }, [animate, progress]);

  const style = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ rotate: "-12deg" }, { scale: 1.6 - 0.6 * progress.get() }],
  }));

  return (
    <Animated.View style={[styles.stamp, style]} pointerEvents="none">
      <Text style={styles.text}>CANCELLED</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  stamp: {
    position: "absolute",
    alignSelf: "center",
    top: "38%",
    borderColor: colors.danger,
    borderWidth: 3,
    borderRadius: radius.sm,
    paddingVertical: 6,
    paddingHorizontal: 16,
    backgroundColor: "rgba(11,11,11,0.6)",
  },
  text: {
    color: colors.danger,
    fontSize: fontSize.xxl,
    fontWeight: "900",
    letterSpacing: 4,
  },
});
