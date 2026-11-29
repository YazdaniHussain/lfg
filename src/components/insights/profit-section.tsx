import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";

import { SegmentedControl } from "@/components/form/segmented-control";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { fetchProfit, type ProfitPeriod, type ProfitRow } from "@/lib/insights";
import { formatRupees } from "@/lib/pricing";

const HEIGHT = 140; // whole chart: the profit part above the zero line + the loss part below

const RANGE_TEXT: Record<ProfitPeriod, string> = {
  day: "Last 14 days",
  week: "Last 12 weeks",
  month: "Last 12 months",
};

type Props = {
  turfId: string | null; // null = all my turfs
  reloadKey: number; // bumps after an expense is added or deleted
};

// Profit = earnings - expenses. Lime bars go up (profit), red bars go down (loss).
export function ProfitSection({ turfId, reloadKey }: Props) {
  const [period, setPeriod] = useState<ProfitPeriod>("week");
  const [rows, setRows] = useState<ProfitRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<number | null>(null);

  useEffect(() => {
    let ignore = false;
    fetchProfit(period, turfId)
      .then((data) => {
        if (ignore) return;
        setRows(data);
        setPicked(null);
        setError(null);
      })
      .catch((e: Error) => {
        if (!ignore) setError(e.message);
      });
    return () => {
      ignore = true;
    };
  }, [period, turfId, reloadKey]);

  const earned = rows?.reduce((s, r) => s + r.earnings, 0) ?? 0;
  const spent = rows?.reduce((s, r) => s + r.expenses, 0) ?? 0;
  const profit = earned - spent;

  // Split the chart's height between the part above zero and the part below,
  // in proportion to the biggest profit and the biggest loss.
  const maxUp = Math.max(0, ...(rows ?? []).map((r) => r.profit));
  const maxDown = Math.max(0, ...(rows ?? []).map((r) => -r.profit));
  const upH = maxUp + maxDown === 0 ? HEIGHT : (HEIGHT * maxUp) / (maxUp + maxDown);
  const downH = HEIGHT - upH;
  const scale = Math.max(1, maxUp, maxDown);
  const shown = picked !== null && rows ? rows[picked] : null;

  return (
    <View style={styles.wrap}>
      <SegmentedControl
        options={[
          { value: "day", label: "Day" },
          { value: "week", label: "Week" },
          { value: "month", label: "Month" },
        ]}
        value={period}
        onChange={setPeriod}
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {!rows ? (
        <ActivityIndicator color={colors.accent} />
      ) : (
        <>
          {/* Totals for the whole range, or the tapped bar. */}
          <Text style={styles.range}>{shown ? shown.label : RANGE_TEXT[period]}</Text>
          <View style={styles.totals}>
            <Total label="Earned" value={shown ? shown.earnings : earned} />
            <Total label="Spent" value={shown ? shown.expenses : spent} />
            <Total label={(shown ? shown.profit : profit) < 0 ? "Loss" : "Profit"} value={shown ? shown.profit : profit} signed />
          </View>

          {/* key: switching Day / Week / Month re-grows the bars from zero. */}
          <View key={period} style={[styles.chart, { height: HEIGHT }]}>
            <View style={[styles.zeroLine, { top: upH }]} />
            {rows.map((r, i) => (
              <ProfitBar
                key={r.period_start}
                index={i}
                profit={r.profit}
                scale={scale}
                upH={upH}
                downH={downH}
                current={i === rows.length - 1}
                picked={picked === i}
                onPress={() => setPicked(picked === i ? null : i)}
              />
            ))}
          </View>

          {/* Months fit one label each ("Nov"); days and weeks show first, middle and last. */}
          {period === "month" ? (
            <View style={styles.labelRow}>
              {rows.map((r) => (
                <Text key={r.period_start} numberOfLines={1} style={styles.label}>
                  {r.label.slice(0, 3)}
                </Text>
              ))}
            </View>
          ) : (
            <View style={styles.spreadLabels}>
              {[0, Math.floor(rows.length / 2), rows.length - 1].map((i) => (
                <Text key={rows[i].period_start} style={styles.labelLoose}>
                  {rows[i].label}
                </Text>
              ))}
            </View>
          )}
          <Text style={styles.hint}>
            {period === "week" ? "Weeks start on Monday. " : ""}Tap a bar for its numbers.
          </Text>
        </>
      )}
    </View>
  );
}

function Total({ label, value, signed }: { label: string; value: number; signed?: boolean }) {
  const colour = !signed ? colors.text : value < 0 ? colors.danger : colors.accent;
  return (
    <View style={styles.total}>
      <Text style={styles.totalLabel}>{label.toUpperCase()}</Text>
      <Text style={[styles.totalValue, { color: colour }]} numberOfLines={1} adjustsFontSizeToFit>
        {signed && value < 0 ? `-${formatRupees(-value)}` : formatRupees(value)}
      </Text>
    </View>
  );
}

type BarProps = {
  index: number;
  profit: number;
  scale: number; // the biggest profit or loss on the chart
  upH: number;
  downH: number;
  current: boolean;
  picked: boolean;
  onPress: () => void;
};

// One column: a lime bar growing UP from the zero line, or a red one growing DOWN.
function ProfitBar({ index, profit, scale, upH, downH, current, picked, onPress }: BarProps) {
  const grow = useSharedValue(0);
  const target = Math.abs(profit) / scale; // 0..1
  useEffect(() => {
    grow.set(withDelay(80 + index * 40, withTiming(target, { duration: 500, easing: Easing.out(Easing.cubic) })));
  }, [target, index, grow]);

  const room = profit >= 0 ? upH : downH;
  const barStyle = useAnimatedStyle(() => ({ height: profit === 0 ? 2 : Math.max(3, grow.get() * room) }));

  const colour = profit < 0 ? colors.danger : colors.accent;
  const faded = profit >= 0 && !current ? { opacity: 0.55 } : null; // older profit bars: a softer accent

  return (
    <Pressable onPress={onPress} style={styles.column} hitSlop={4}>
      <View style={[styles.half, { height: upH, justifyContent: "flex-end" }]}>
        {profit >= 0 ? <Animated.View style={[styles.bar, styles.barUp, { backgroundColor: colour }, faded, picked && styles.barPicked, barStyle]} /> : null}
      </View>
      <View style={[styles.half, { height: downH, justifyContent: "flex-start" }]}>
        {profit < 0 ? <Animated.View style={[styles.bar, styles.barDown, { backgroundColor: colour }, picked && styles.barPicked, barStyle]} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.md,
  },
  range: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "800",
    letterSpacing: 1,
  },
  totals: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  total: {
    flex: 1,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    padding: spacing.sm,
  },
  totalLabel: {
    color: colors.textMuted,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1,
  },
  totalValue: {
    fontSize: fontSize.lg,
    fontWeight: "900",
  },
  chart: {
    flexDirection: "row",
    gap: 3,
  },
  zeroLine: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: colors.textMuted,
  },
  column: {
    flex: 1,
  },
  half: {
    width: "100%",
  },
  bar: {
    width: "100%",
  },
  barUp: {
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  barDown: {
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
  },
  barPicked: {
    backgroundColor: colors.text,
  },
  labelRow: {
    flexDirection: "row",
    gap: 3,
  },
  spreadLabels: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  label: {
    flex: 1,
    textAlign: "center",
    color: colors.textMuted,
    fontSize: 10,
  },
  labelLoose: {
    color: colors.textMuted,
    fontSize: 10,
  },
  hint: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.md,
  },
});
