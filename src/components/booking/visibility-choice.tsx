import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { StyleSheet, Text, View } from "react-native";

import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import type { Visibility } from "@/lib/booking";

type Props = {
  value: Visibility;
  onChange: (value: Visibility) => void;
  openSpots: number; // spots strangers could still fill
};

// Two side-by-side cards: OPEN or LOCKED, each with a one-line explanation.
export function VisibilityChoice({ value, onChange, openSpots }: Props) {
  return (
    <View style={styles.row}>
      <Option
        icon="lock-open-variant-outline"
        title="OPEN"
        text={
          openSpots > 0
            ? `Strangers can join the other ${openSpots} ${openSpots === 1 ? "spot" : "spots"} and pay for themselves.`
            : "You've taken every spot, so nobody else can join."
        }
        selected={value === "open"}
        onPress={() => onChange("open")}
      />
      <Option
        icon="lock-outline"
        title="LOCKED"
        text="Just your group. Nobody else can join."
        selected={value === "locked"}
        onPress={() => onChange("locked")}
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
      <MaterialCommunityIcons name={icon} size={24} color={selected ? colors.onAccent : colors.accent} />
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
    letterSpacing: 1,
  },
  text: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  textSelected: {
    color: colors.onAccent,
  },
});
