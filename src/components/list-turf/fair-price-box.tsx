import { StyleSheet, Text, View } from "react-native";

import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { formatRupees } from "@/lib/pricing";
import { fairPriceCheck, type FormState } from "@/lib/turf-form";

type Prices = Pick<FormState, "maxPlayers" | "pricePerPerson" | "pricePerHour">;

// Live fair-price check under the price boxes (same rule as the database, 018):
// a full individual game must earn at least the whole-turf price. Lime when
// fine (with the players needed), red when not. Hidden until all three are typed.
export function FairPriceBox({ prices }: { prices: Prices }) {
  const fair = fairPriceCheck(prices);
  if (!fair) return null;

  return (
    <View style={[styles.box, !fair.ok && styles.boxBad]}>
      <Text style={[styles.main, !fair.ok && styles.bad]}>
        Full individual game: {fair.max} x {formatRupees(fair.perPerson)} = {formatRupees(fair.full)}{" "}
        {fair.ok ? "✓" : `(less than ${formatRupees(fair.perHour)})`}
      </Text>
      <Text style={styles.sub}>
        {fair.ok
          ? `Individual games need ${fair.needed} players to go ahead or be made private (${formatRupees(fair.perHour)} ÷ ${formatRupees(fair.perPerson)}, rounded up).`
          : "It must earn at least your whole-turf price. Raise the price per person or max players, or lower the price per hour."}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: spacing.xs,
    backgroundColor: colors.accentSurface,
    borderColor: colors.accent,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  boxBad: {
    backgroundColor: colors.dangerSurface,
    borderColor: colors.danger,
  },
  main: {
    color: colors.accent,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  bad: {
    color: colors.danger,
  },
  sub: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
});
