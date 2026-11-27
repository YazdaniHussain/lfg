import { StyleSheet, Text, View } from "react-native";

import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { formatRupees } from "@/lib/pricing";
import { useCountUp } from "@/lib/use-count-up";

type Props = {
  total: number;
  formula: string; // e.g. "3 x ₹100" or "Whole turf · 1 hour"
  note?: string;
};

// Big total that rolls to its new value, with how it was worked out underneath.
export function PriceBreakdown({ total, formula, note }: Props) {
  const shownTotal = useCountUp(total);

  return (
    <View style={styles.card}>
      <Text style={styles.label}>TOTAL</Text>
      <Text style={styles.total}>{total === 0 ? "Free" : formatRupees(shownTotal)}</Text>
      <Text style={styles.formula}>{formula}</Text>
      {note ? <Text style={styles.note}>{note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderColor: colors.accent,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  label: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "800",
    letterSpacing: 1.5,
  },
  total: {
    color: colors.accent,
    fontSize: 44,
    fontWeight: "900",
    letterSpacing: -1,
  },
  formula: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "600",
  },
  note: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
});
