import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { StyleSheet, Text, View } from "react-native";

import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, radius, spacing } from "@/constants/theme";

export type GroupPrivacy = "private" | "open";

type Props = {
  value: GroupPrivacy;
  onChange: (value: GroupPrivacy) => void;
};

// Whole-turf bookings only: keep the turf to your group, or let others join.
export function VisibilityChoice({ value, onChange }: Props) {
  return (
    <View style={styles.row}>
      <Option
        icon="lock-outline"
        title="Private"
        text="Only your group plays."
        selected={value === "private"}
        onPress={() => onChange("private")}
      />
      <Option
        icon="account-multiple-plus-outline"
        title="Open to others"
        text="Let a few more players join, free or paid."
        selected={value === "open"}
        onPress={() => onChange("open")}
      />
    </View>
  );
}

type OptionProps = {
  icon: ComponentProps<typeof MaterialCommunityIcons>["name"];
  title: string;
  text: string;
  selected: boolean;
  onPress: () => void;
};

function Option({ icon, title, text, selected, onPress }: OptionProps) {
  return (
    <PressableScale onPress={onPress} style={[styles.card, selected && styles.cardSelected]}>
      <MaterialCommunityIcons name={icon} size={22} color={selected ? colors.onAccent : colors.accent} />
      <Text style={[styles.title, selected && styles.textSelected]}>{title}</Text>
      <Text style={[styles.text, selected && styles.textSelected]}>{text}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  card: {
    flex: 1,
    gap: spacing.xs,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  cardSelected: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "900",
  },
  text: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  textSelected: {
    color: colors.onAccent,
  },
});
