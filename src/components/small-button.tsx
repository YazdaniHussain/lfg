import { ActivityIndicator, StyleSheet, Text } from "react-native";

import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, radius, spacing } from "@/constants/theme";

type Props = {
  title: string;
  onPress: () => void;
  loading?: boolean;
  accent?: boolean; // lime instead of grey, for the main action
};

// Compact button (like Instagram's "Edit profile"): short, grey, rounded.
export function SmallButton({ title, onPress, loading, accent }: Props) {
  return (
    <PressableScale
      onPress={onPress}
      disabled={loading}
      style={[styles.button, accent && styles.accent]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={accent ? colors.onAccent : colors.text} />
      ) : (
        <Text style={[styles.text, accent && styles.accentText]}>{title}</Text>
      )}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  button: {
    flex: 1,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    backgroundColor: colors.border, // a step lighter than cards
  },
  accent: {
    backgroundColor: colors.accent,
  },
  text: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "700",
  },
  accentText: {
    color: colors.onAccent,
  },
});
