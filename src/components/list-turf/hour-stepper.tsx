import { MaterialCommunityIcons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { formatHour } from "@/lib/turf-form";

type Props = {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (hour: number) => void;
};

// Compact "−  6 AM  +" picker for opening/closing hours.
export function HourStepper({ label, value, min, max, onChange }: Props) {
  return (
    <View style={styles.box}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row}>
        <StepButton icon="minus" disabled={value <= min} onPress={() => onChange(value - 1)} />
        <Animated.Text key={value} entering={FadeIn.duration(150)} style={styles.value}>
          {formatHour(value)}
        </Animated.Text>
        <StepButton icon="plus" disabled={value >= max} onPress={() => onChange(value + 1)} />
      </View>
    </View>
  );
}

function StepButton({ icon, disabled, onPress }: { icon: "minus" | "plus"; disabled: boolean; onPress: () => void }) {
  return (
    <PressableScale onPress={onPress} disabled={disabled} style={[styles.button, disabled && styles.buttonOff]}>
      <MaterialCommunityIcons name={icon} size={20} color={disabled ? colors.textMuted : colors.onAccent} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  box: {
    flex: 1,
    gap: spacing.xs,
  },
  label: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "700",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.xs,
  },
  button: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonOff: {
    backgroundColor: colors.border,
  },
  value: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
});
