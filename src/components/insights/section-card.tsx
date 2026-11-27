import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import { Appear } from "@/components/appear";
import { colors, fontSize, radius, spacing } from "@/constants/theme";

type Props = {
  index: number; // stagger position on the screen
  title: string;
  subtitle?: string;
  right?: ReactNode; // e.g. a small toggle next to the title
  children: ReactNode;
};

// The rounded card every Insights section sits in.
export function SectionCard({ index, title, subtitle, right, children }: Props) {
  return (
    <Appear index={index} style={styles.card}>
      <View style={styles.head}>
        <View style={styles.flex1}>
          <Text style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
        {right}
      </View>
      {children}
    </Appear>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  flex1: {
    flex: 1,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "900",
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    marginTop: 2,
  },
});
