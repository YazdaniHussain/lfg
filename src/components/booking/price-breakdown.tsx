import { StyleSheet, Text, View } from "react-native";

import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { formatRupees, priceForSpots, type TurfPricing } from "@/lib/pricing";
import { useCountUp } from "@/lib/use-count-up";

type Props = {
  turf: TurfPricing;
  spots: number;
};

// "10 x ₹100 + 2 extra x ₹130 = ₹1,260" with a big total that rolls to its new value.
export function PriceBreakdown({ turf, spots }: Props) {
  const price = priceForSpots(turf, spots);
  const shownTotal = useCountUp(price.total);

  const parts = [`${price.normalSpots} x ${formatRupees(turf.price_per_person)}`];
  if (price.extraSpots > 0) {
    parts.push(`${price.extraSpots} extra x ${formatRupees(turf.extra_player_price)}`);
  }

  return (
    <View style={styles.card}>
      <Text style={styles.label}>TOTAL</Text>
      <Text style={styles.total}>{formatRupees(shownTotal)}</Text>
      <Text style={styles.formula}>
        {parts.join(" + ")} = {formatRupees(price.total)}
      </Text>
      <Text style={styles.note}>
        Spots 1-{turf.max_players}: {formatRupees(turf.price_per_person)} each
        {turf.max_extra_players > 0
          ? ` · extra spots: ${formatRupees(turf.extra_player_price)} each`
          : ""}
      </Text>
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
