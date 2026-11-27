import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";

import { colors, fontSize, spacing } from "@/constants/theme";
import { STAR_WORDS } from "@/lib/reviews";

type Props = {
  value: number; // 0 = none picked yet
  onChange: (stars: number) => void;
};

// Five big stars. Tapping the 4th lights stars 1-4 one after another, like
// a small wave, each giving a gentle pulse as it turns lime.
export function StarPicker({ value, onChange }: Props) {
  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Star key={n} n={n} lit={n <= value} onPress={() => onChange(n)} />
        ))}
      </View>
      <Text style={[styles.word, value === 0 && styles.wordEmpty]}>
        {value === 0 ? "Tap a star" : STAR_WORDS[value]}
      </Text>
    </View>
  );
}

function Star({ n, lit, onPress }: { n: number; lit: boolean; onPress: () => void }) {
  const scale = useSharedValue(1);

  useEffect(() => {
    if (!lit) return;
    // Star n waits a little longer than star n-1: that's the wave.
    scale.set(
      withDelay(
        (n - 1) * 60,
        withSequence(
          withTiming(1.2, { duration: 140, easing: Easing.out(Easing.cubic) }),
          withTiming(1, { duration: 180, easing: Easing.inOut(Easing.cubic) })
        )
      )
    );
  }, [lit, n, scale]);

  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  return (
    <Pressable onPress={onPress} hitSlop={6} accessibilityRole="button" accessibilityLabel={`${n} stars`}>
      <Animated.View style={style}>
        <MaterialCommunityIcons name={lit ? "star" : "star-outline"} size={46} color={lit ? colors.accent : colors.textMuted} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    gap: spacing.sm,
  },
  row: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  word: {
    color: colors.accent,
    fontSize: fontSize.lg,
    fontWeight: "900",
  },
  wordEmpty: {
    color: colors.textMuted,
    fontWeight: "600",
  },
});
