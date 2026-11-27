import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { StyleSheet, Text, View } from "react-native";

import { colors, fontSize, spacing } from "@/constants/theme";

type Props = {
  icon: ComponentProps<typeof MaterialCommunityIcons>["name"];
  title: string;
  step: string; // e.g. "Step 16"
};

// Placeholder for screens that aren't built yet.
export function ComingSoon({ icon, title, step }: Props) {
  return (
    <View style={styles.screen}>
      <MaterialCommunityIcons name={icon} size={48} color={colors.accent} />
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.step}>Coming in {step}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
    gap: spacing.sm,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "800",
  },
  step: {
    color: colors.textMuted,
    fontSize: fontSize.md,
  },
});
