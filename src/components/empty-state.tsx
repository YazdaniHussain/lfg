import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Appear } from "@/components/appear";
import { SmallButton } from "@/components/small-button";
import { colors, fontSize, radius, spacing } from "@/constants/theme";

type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];

// The same friendly "nothing here yet" look on every screen: an icon in a
// soft lime circle, a short title, one line of help, and an optional action.
export function EmptyState(props: {
  icon: IconName;
  title: string;
  text?: string;
  action?: { label: string; onPress: () => void };
}) {
  const { icon, title, text, action } = props;
  return (
    <Appear index={0} style={styles.box}>
      <View style={styles.iconCircle}>
        <MaterialCommunityIcons name={icon} size={36} color={colors.accent} />
      </View>
      <Text style={styles.title}>{title}</Text>
      {text ? <Text style={styles.text}>{text}</Text> : null}
      {action ? (
        <View style={styles.action}>
          <SmallButton title={action.label} accent onPress={action.onPress} />
        </View>
      ) : null}
    </Appear>
  );
}

const styles = StyleSheet.create({
  box: {
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xxl,
    paddingHorizontal: spacing.lg,
  },
  iconCircle: {
    width: 76,
    height: 76,
    borderRadius: radius.pill,
    backgroundColor: colors.accentSurface,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.xs,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "800",
    textAlign: "center",
  },
  text: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    textAlign: "center",
  },
  action: {
    marginTop: spacing.sm,
  },
});
