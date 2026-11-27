import { ActivityIndicator, StyleSheet, Text } from "react-native";

import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, radius, spacing } from "@/constants/theme";

type Props = {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: "solid" | "outline";
};

export function PrimaryButton({ title, onPress, loading, disabled, variant = "solid" }: Props) {
  const outline = variant === "outline";
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled || loading}
      style={[styles.button, outline && styles.outline, (disabled || loading) && styles.disabled]}
    >
      {loading ? (
        <ActivityIndicator color={outline ? colors.accent : colors.onAccent} />
      ) : (
        <Text style={[styles.text, outline && styles.outlineText]}>{title}</Text>
      )}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  button: {
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: spacing.lg,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.accent,
    // Lime glow under the button (iOS + web; Android uses elevation instead).
    shadowColor: colors.accent,
    shadowOpacity: 0.35,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  outline: {
    backgroundColor: "transparent",
    shadowOpacity: 0,
    elevation: 0,
  },
  disabled: {
    opacity: 0.5,
  },
  text: {
    color: colors.onAccent,
    fontSize: fontSize.lg,
    fontWeight: "900",
    letterSpacing: 0.5,
  },
  outlineText: {
    color: colors.accent,
  },
});
