import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";

import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { formatRupees } from "@/lib/pricing";

export type EarningsBar = { key: string; label: string; value: number };

const HEIGHT = 110;

type Props = {
  bars: EarningsBar[]; // oldest first; the last one is "now" and drawn in lime
};

const MAX_LABELS = 12; // more than this don't fit under thin bars

// Vertical bars drawn with plain Views. Tap a bar to see its exact amount.
export function EarningsBars({ bars }: Props) {
  const [picked, setPicked] = useState<number | null>(null);
  const max = Math.max(1, ...bars.map((b) => b.value));
  const total = bars.reduce((sum, b) => sum + b.value, 0);
  const shown = picked !== null ? bars[picked] : null;

  return (
    <View style={styles.wrap}>
      <Text style={styles.readout}>
        {shown ? (
          <>
            {shown.label} · <Text style={styles.readoutStrong}>{formatRupees(shown.value)}</Text>
          </>
        ) : (
          <>
            Total · <Text style={styles.readoutStrong}>{formatRupees(total)}</Text>
          </>
        )}
      </Text>
      <View style={styles.row}>
        {bars.map((b, i) => (
          <Bar
            key={b.key}
            index={i}
            share={b.value / max}
            current={i === bars.length - 1}
            picked={picked === i}
            onPress={() => setPicked(picked === i ? null : i)}
          />
        ))}
      </View>
      {bars.length <= MAX_LABELS ? (
        <View style={styles.row}>
          {bars.map((b) => (
            <Text key={b.key} numberOfLines={1} style={styles.label}>
              {b.label}
            </Text>
          ))}
        </View>
      ) : (
        // Long charts (30 days): just the first, middle and last dates.
        <View style={styles.spreadLabels}>
          {[0, Math.floor(bars.length / 2), bars.length - 1].map((i) => (
            <Text key={bars[i].key} style={styles.labelLoose}>
              {bars[i].label}
            </Text>
          ))}
        </View>
      )}
    </View>
  );
}

function Bar(props: { index: number; share: number; current: boolean; picked: boolean; onPress: () => void }) {
  const { index, share, current, picked, onPress } = props;
  const grow = useSharedValue(0);
  useEffect(() => {
    grow.set(withDelay(100 + index * 25, withTiming(share, { duration: 500, easing: Easing.out(Easing.cubic) })));
  }, [share, index, grow]);
  const barStyle = useAnimatedStyle(() => ({ height: Math.max(3, grow.get() * HEIGHT) }));

  return (
    <Pressable onPress={onPress} style={styles.column} hitSlop={4}>
      <Animated.View
        style={[styles.bar, current && styles.barCurrent, picked && styles.barPicked, barStyle]}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.sm,
  },
  readout: {
    color: colors.textMuted,
    fontSize: fontSize.md,
  },
  readoutStrong: {
    color: colors.text,
    fontWeight: "900",
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 2,
  },
  column: {
    flex: 1,
    height: HEIGHT,
    justifyContent: "flex-end",
  },
  bar: {
    width: "100%",
    borderRadius: radius.sm / 2,
    backgroundColor: colors.border,
  },
  barCurrent: {
    backgroundColor: colors.accent,
  },
  barPicked: {
    backgroundColor: colors.text,
  },
  label: {
    flex: 1,
    textAlign: "center",
    color: colors.textMuted,
    fontSize: 10,
  },
  spreadLabels: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  labelLoose: {
    color: colors.textMuted,
    fontSize: 10,
  },
});
