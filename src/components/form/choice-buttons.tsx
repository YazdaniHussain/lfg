import { StyleSheet, Text, View } from "react-native";

import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, radius, spacing } from "@/constants/theme";

type Option<T extends string> = { value: T; label: string };

type Props<T extends string> = {
  label: string;
  options: Option<T>[];
  value: T | null;
  onChange: (value: T) => void;
  error?: string | null;
};

// A row of buttons where exactly one can be selected (like radio buttons).
export function ChoiceButtons<T extends string>({ label, options, value, onChange, error }: Props<T>) {
  return (
    <View style={styles.wrapper}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <PressableScale
              key={option.value}
              onPress={() => onChange(option.value)}
              style={[styles.button, selected && styles.buttonSelected]}
            >
              <Text style={[styles.buttonText, selected && styles.buttonTextSelected]}>
                {option.label}
              </Text>
            </PressableScale>
          );
        })}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.xs,
  },
  label: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "700",
  },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  button: {
    flexGrow: 1,
    alignItems: "center",
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
  },
  buttonSelected: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  buttonText: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "700",
  },
  buttonTextSelected: {
    color: colors.onAccent,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.sm,
  },
});
