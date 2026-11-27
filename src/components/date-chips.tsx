import { ScrollView, StyleSheet, Text } from "react-native";

import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import type { DayOption } from "@/lib/time";

type Props = {
  days: DayOption[];
  selectedKey: string;
  onSelect: (day: DayOption) => void;
};

export function DateChips({ days, selectedKey, onSelect }: Props) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {days.map((day) => {
        const selected = day.key === selectedKey;
        return (
          <PressableScale
            key={day.key}
            onPress={() => onSelect(day)}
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
  chip: {
    minWidth: 76,
    alignItems: "center",
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
  },
  chipSelected: {
    backgroundColor: colors.accent,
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
