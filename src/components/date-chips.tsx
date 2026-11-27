import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import type { DayOption } from "@/lib/time";

type Props = {
  days: DayOption[];
  selectedKey: string;
  onSelect: (day: DayOption) => void;
};

type ChipBox = { x: number; width: number };
const GLIDE = { duration: 260, easing: Easing.out(Easing.cubic) };

// Day chips with one lime highlight that glides to the chosen day
// (it moves and resizes) instead of jumping.
export function DateChips({ days, selectedKey, onSelect }: Props) {
  const [boxes, setBoxes] = useState<Record<string, ChipBox>>({}); // where each chip sits
  const x = useSharedValue(0);
  const width = useSharedValue(0);

  const target = boxes[selectedKey];
  useEffect(() => {
    if (!target) return;
    // First time: place it without animating; afterwards: glide.
    const first = width.get() === 0;
    x.set(first ? target.x : withTiming(target.x, GLIDE));
    width.set(first ? target.width : withTiming(target.width, GLIDE));
  }, [target, x, width]);

  const highlightStyle = useAnimatedStyle(() => ({
    width: width.get(),
    transform: [{ translateX: x.get() }],
    opacity: width.get() === 0 ? 0 : 1,
  }));

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      <Animated.View style={[styles.highlight, highlightStyle]} pointerEvents="none" />
      {days.map((day) => {
        const selected = day.key === selectedKey;
        return (
          <PressableScale
            key={day.key}
            onPress={() => onSelect(day)}
            onLayout={(e) => {
              const { x: chipX, width: chipWidth } = e.nativeEvent.layout;
              setBoxes((old) => ({ ...old, [day.key]: { x: chipX, width: chipWidth } }));
            }}
            style={[styles.chip, selected && styles.chipSelected]}
          >
            <Text style={[styles.label, selected && styles.textSelected]}>{day.label}</Text>
            <Text style={[styles.date, selected && styles.textSelected]}>{day.dateText}</Text>
          </PressableScale>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: spacing.sm,
  },
  highlight: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: radius.md,
    backgroundColor: colors.accent,
  },
  chip: {
    minWidth: 76,
    alignItems: "center",
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderColor: colors.border,
    borderWidth: 1,
    // No background: the gliding highlight shows through behind the chosen chip.
  },
  chipSelected: {
    borderColor: colors.accent,
  },
  label: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  date: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    marginTop: 2,
  },
  textSelected: {
    color: colors.onAccent,
  },
});
