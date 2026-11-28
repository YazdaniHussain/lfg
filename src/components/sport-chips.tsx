import { MaterialCommunityIcons } from "@expo/vector-icons";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { PressableScale } from "@/components/pressable-scale";
import { SPORT_ICONS, SPORT_LABELS } from "@/constants/sports";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import type { Sport } from "@/lib/turfs";

type Option = Sport | "all";

type Props = {
  options: Option[];
  selected: Option[]; // one value for a filter, several for "pick your sports"
  onPress: (value: Option) => void;
  slide?: boolean; // true: one sliding row (filters); false: wraps onto lines (forms)
  label?: string;
  error?: string | null;
};

// Sport chips with icons. Lime = selected. As a sliding bar it filters
// (Tournaments tab); as a grid it picks the sports a turf has.
export function SportChips({ options, selected, onPress, slide, label, error }: Props) {
  const chips = options.map((value) => {
    const on = selected.includes(value);
    return (
      <PressableScale
        key={value}
        onPress={() => onPress(value)}
        style={[styles.chip, on && styles.chipOn]}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
      >
        <MaterialCommunityIcons
          name={value === "all" ? "view-grid-outline" : SPORT_ICONS[value]}
          size={16}
          color={on ? colors.onAccent : colors.textMuted}
        />
        <Text style={[styles.text, on && styles.textOn]}>{value === "all" ? "All" : SPORT_LABELS[value]}</Text>
      </PressableScale>
    );
  });

  return (
    <View style={styles.wrap}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      {slide ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          {chips}
        </ScrollView>
      ) : (
        <View style={styles.grid}>{chips}</View>
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.sm,
  },
  label: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
  row: {
    gap: spacing.sm,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  chipOn: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  text: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
  textOn: {
    color: colors.onAccent,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.sm,
  },
});
