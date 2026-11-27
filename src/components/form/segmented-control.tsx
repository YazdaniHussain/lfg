import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { colors, fontSize, radius, spacing } from "@/constants/theme";

// disabled: shown greyed out (so people know it exists) but can't be picked.
type Option<T extends string> = { value: T; label: string; disabled?: boolean };

type Props<T extends string> = {
  label?: string;
  options: Option<T>[];
  value: T | null;
  onChange: (value: T) => void;
  error?: string | null;
  hint?: string | null; // small grey note under the bar
};

const PADDING = 3;

// One slim bar with all choices side by side. A lime pill slides under the
// chosen one. Uses one row instead of a block of big buttons.
export function SegmentedControl<T extends string>({ label, options, value, onChange, error, hint }: Props<T>) {
  const [width, setWidth] = useState(0); // measured, so the pill knows how wide one option is
  const selectedIndex = options.findIndex((o) => o.value === value);
  const segment = options.length > 0 ? (width - PADDING * 2) / options.length : 0;

  const x = useSharedValue(0);
  useEffect(() => {
    x.set(withTiming(Math.max(0, selectedIndex) * segment, { duration: 220, easing: Easing.out(Easing.cubic) }));
  }, [selectedIndex, segment, x]);

  const pillStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  return (
    <View style={styles.wrapper}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View
        style={[styles.track, error ? styles.trackError : null]}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      >
        {selectedIndex >= 0 && segment > 0 ? (
          <Animated.View style={[styles.pill, { width: segment }, pillStyle]} />
        ) : null}
        {options.map((option, i) => (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            disabled={option.disabled}
            style={styles.option}
            accessibilityRole="button"
            accessibilityState={{ selected: i === selectedIndex, disabled: option.disabled }}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.optionText,
                option.disabled && styles.optionTextDisabled,
                i === selectedIndex && styles.optionTextSelected,
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        ))}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.xs,
  },
  label: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "700",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  track: {
    flexDirection: "row",
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.pill,
    padding: PADDING,
  },
  trackError: {
    borderColor: colors.danger,
  },
  pill: {
    position: "absolute",
    top: PADDING,
    bottom: PADDING,
    left: PADDING,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
  },
  option: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: spacing.sm + 2,
  },
  optionText: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "700",
  },
  optionTextDisabled: {
    color: colors.textMuted,
    opacity: 0.5,
  },
  optionTextSelected: {
    color: colors.onAccent,
  },
  hint: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.sm,
  },
});
