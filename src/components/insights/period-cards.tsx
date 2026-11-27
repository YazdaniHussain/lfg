import { MaterialCommunityIcons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";

import { Appear } from "@/components/appear";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { percentChange, type PeriodCard } from "@/lib/insights";
import { formatRupees } from "@/lib/pricing";
import { useCountUp } from "@/lib/use-count-up";

// This month as one big card, today and this week as two half cards below.
// Each shows earnings, bookings and the change vs the period before.
export function PeriodCards({ periods }: { periods: PeriodCard[] }) {
  const month = periods.find((p) => p.key === "month");
  const others = periods.filter((p) => p.key !== "month");

  return (
    <View style={styles.wrap}>
      {month ? (
        <Appear index={0}>
          <Card period={month} big />
        </Appear>
      ) : null}
      <View style={styles.row}>
        {others.map((p, i) => (
          <Appear key={p.key} index={i + 1} style={styles.flex1}>
            <Card period={p} />
          </Appear>
        ))}
      </View>
    </View>
  );
}

function Card({ period, big }: { period: PeriodCard; big?: boolean }) {
  const shown = useCountUp(period.earnings, 700, 0); // rolls up from 0 on load
  const change = percentChange(period.earnings, period.previous);
  const tint = change.up === null ? colors.textMuted : change.up ? colors.accent : colors.danger;
  const arrow = change.up === null ? "minus" : change.up ? "arrow-top-right" : "arrow-bottom-right";

  return (
    <View style={[styles.card, big && styles.cardBig]}>
      <Text style={styles.label}>{period.label.toUpperCase()}</Text>
      <Text style={[styles.amount, big && styles.amountBig]} numberOfLines={1} adjustsFontSizeToFit>
        {formatRupees(shown)}
      </Text>
      <View style={styles.changeRow}>
        <View style={[styles.badge, { borderColor: tint }]}>
          <MaterialCommunityIcons name={arrow} size={14} color={tint} />
          <Text style={[styles.badgeText, { color: tint }]}>{change.text}</Text>
        </View>
        <Text style={styles.vs} numberOfLines={1}>
          vs {period.vs}
        </Text>
      </View>
      <Text style={styles.bookings}>
        {period.bookings} {period.bookings === 1 ? "booking" : "bookings"}
        <Text style={styles.vs}> · {period.previous_bookings} before</Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.md,
  },
  row: {
    flexDirection: "row",
    gap: spacing.md,
  },
  flex1: {
    flex: 1,
  },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  cardBig: {
    borderColor: colors.accent,
  },
  label: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "800",
    letterSpacing: 1.5,
  },
  amount: {
    color: colors.text,
    fontSize: fontSize.xxl,
    fontWeight: "900",
  },
  amountBig: {
    color: colors.accent,
    fontSize: 44,
  },
  changeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    flexWrap: "wrap",
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  badgeText: {
    fontSize: fontSize.sm,
    fontWeight: "800",
  },
  vs: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  bookings: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
});
