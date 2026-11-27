import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Appear } from "@/components/appear";
import { colors, fontSize, radius, spacing } from "@/constants/theme";

type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];

type Props = {
  badgeIcon: IconName;
  badge: string; // small pill above the title, e.g. "PLAYER"
  title: string; // first, white part of the headline
  accent: string; // second, lime part of the headline
  subtitle: string;
  watermark: IconName; // big faded icon in the corner, for atmosphere
};

// The bold top section of the log-in and sign-up screens.
export function AuthHeader({ badgeIcon, badge, title, accent, subtitle, watermark }: Props) {
  return (
    <View style={styles.wrapper}>
      {/* Decoration only: a soft lime glow and a huge faded icon behind the text. */}
      <View style={styles.glow} pointerEvents="none" />
      <MaterialCommunityIcons
        name={watermark}
        size={180}
        color={colors.accent}
        style={styles.watermark}
        pointerEvents="none"
      />

      <Appear index={0}>
        <View style={styles.badge}>
          <MaterialCommunityIcons name={badgeIcon} size={14} color={colors.onAccent} />
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      </Appear>
      <Appear index={1}>
        <Text style={styles.title}>
          {title}
          {"\n"}
          <Text style={styles.accent}>{accent}</Text>
        </Text>
      </Appear>
      <Appear index={2}>
        <Text style={styles.subtitle}>{subtitle}</Text>
      </Appear>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
    gap: spacing.md,
  },
  glow: {
    position: "absolute",
    top: -60,
    right: -80,
    width: 240,
    height: 240,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    opacity: 0.07,
  },
  watermark: {
    position: "absolute",
    top: -10,
    right: -30,
    opacity: 0.06,
    transform: [{ rotate: "-15deg" }],
  },
  badge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  badgeText: {
    color: colors.onAccent,
    fontSize: fontSize.sm,
    fontWeight: "900",
    letterSpacing: 1.5,
  },
  title: {
    color: colors.text,
    fontSize: 40,
    lineHeight: 44,
    fontWeight: "900",
    letterSpacing: -1,
  },
  accent: {
    color: colors.accent,
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: fontSize.lg,
  },
});
