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
  secondary?: { label: string; onPress: () => void }; // a second, grey button
}) {
  const { icon, title, text, action, secondary } = props;
  return (
    <Appear index={0} style={styles.box}>
      <View style={styles.iconCircle}>
        <MaterialCommunityIcons name={icon} size={36} color={colors.accent} />
      </View>
      <Text style={styles.title}>{title}</Text>
      {text ? <Text style={styles.text}>{text}</Text> : null}
      {action || secondary ? (
        <View style={styles.action}>
          {action ? <SmallButton title={action.label} accent onPress={action.onPress} /> : null}
          {secondary ? <SmallButton title={secondary.label} onPress={secondary.onPress} /> : null}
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
    flexDirection: "row", // SmallButton stretches sideways (flex: 1), so give it a row
    alignSelf: "stretch",
    gap: spacing.sm,
    marginTop: spacing.md,
  },
});
