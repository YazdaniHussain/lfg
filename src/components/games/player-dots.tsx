import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";

import { colors, radius, spacing } from "@/constants/theme";

type Props = {
  players: number; // circles to draw
  joined: number; // filled ones (on the app already)
  highlight?: number | null; // index of "your" circle, filled with a short grow + fade
};

// A row of player circles: lime = on LFG, outline = still open.
export function PlayerDots({ players, joined, highlight = null }: Props) {
  return (
    <View style={styles.row}>
      {Array.from({ length: players }, (_, i) => (
        <Dot key={i} filled={i < joined} isYou={i === highlight} />
      ))}
    </View>
  );
}

function Dot({ filled, isYou }: { filled: boolean; isYou: boolean }) {
  const fill = useSharedValue(filled && !isYou ? 1 : 0);

  useEffect(() => {
    // Your circle fills a moment after you join; the others are already full.
    fill.set(filled ? withDelay(isYou ? 250 : 0, withTiming(1, { duration: 380, easing: Easing.out(Easing.cubic) })) : 0);
  }, [filled, isYou, fill]);

  const inner = useAnimatedStyle(() => ({
    opacity: fill.get(),
    transform: [{ scale: 0.4 + 0.6 * fill.get() }],
  }));

  return (
    <View style={[styles.dot, isYou && styles.dotYou]}>
      <Animated.View style={[styles.inner, inner]}>
        <MaterialCommunityIcons name={isYou ? "check-bold" : "account"} size={16} color={colors.onAccent} />
      </Animated.View>
    </View>
  );
}

const SIZE = 34;

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  dot: {
    width: SIZE,
    height: SIZE,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  dotYou: {
    borderColor: colors.accent,
  },
  inner: {
    width: SIZE - 6,
    height: SIZE - 6,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
});
