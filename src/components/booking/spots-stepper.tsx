import { MaterialCommunityIcons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, radius, spacing } from "@/constants/theme";

type Props = {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  caption?: string; // under the number; default "of N spots"
};

// −  7  +   The number fades to its new value each time it changes.
export function SpotsStepper({ value, min, max, onChange, caption }: Props) {
  return (
    <View style={styles.row}>
      <StepButton icon="minus" disabled={value <= min} onPress={() => onChange(value - 1)} />
      <View style={styles.valueBox}>
        {/* key={value}: a new Text each time, so it fades in fresh on every change. */}
        <Animated.Text key={value} entering={FadeIn.duration(160)} style={styles.value}>
          {value}
        </Animated.Text>
        <Text style={styles.caption}>{caption ?? `of ${max} spots`}</Text>
      </View>
      <StepButton icon="plus" disabled={value >= max} onPress={() => onChange(value + 1)} />
    </View>
  );
}

function StepButton({
  icon,
  disabled,
  onPress,
}: {
  icon: "minus" | "plus";
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      scaleTo={0.95}
      style={[styles.stepButton, disabled && styles.stepButtonDisabled]}
      accessibilityLabel={icon === "plus" ? "Add a spot" : "Remove a spot"}
    >
      <MaterialCommunityIcons name={icon} size={28} color={disabled ? colors.textMuted : colors.onAccent} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  stepButton: {
    width: 56,
    height: 56,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  stepButtonDisabled: {
    backgroundColor: colors.border,
  },
  valueBox: {
    alignItems: "center",
  },
  value: {
    color: colors.text,
    fontSize: 56,
    fontWeight: "900",
    lineHeight: 62,
  },
  caption: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
});
