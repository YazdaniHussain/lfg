import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, FadeIn } from "react-native-reanimated";

import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { hourLabel, WEEKDAY_SHORT, type HeatCell } from "@/lib/insights";

const LABEL_W = 34; // space for "Mon" at the left of each row
const GAP = 2;

type Props = {
  cells: HeatCell[]; // only the busy boxes; everything else is 0
  open: number; // first hour shown
  close: number; // hour after the last one shown
};

// 7 rows (Mon-Sun) x one column per opening hour. The more players in that
// weekday + hour, the brighter the lime box. Tap a box to see its number.
// The boxes appear as a diagonal wave from the top-left corner.
export function Heatmap({ cells, open, close }: Props) {
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<HeatCell | null>(null);

  const hours = Array.from({ length: Math.max(1, close - open) }, (_, i) => open + i);
  const players = new Map(cells.map((c) => [`${c.dow}-${c.hour}`, c.players]));
  const max = Math.max(1, ...cells.map((c) => c.players));
  const busiest = cells.reduce<HeatCell | null>((best, c) => (!best || c.players > best.players ? c : best), null);

  const cellW = width > 0 ? (width - LABEL_W) / hours.length : 0;
  const cellH = Math.min(26, Math.max(14, cellW));
  const shown = picked ?? busiest;

  return (
    <View style={styles.wrap} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <Text style={styles.readout}>
        {shown
          ? `${picked ? "" : "Busiest: "}${WEEKDAY_SHORT[shown.dow - 1]} ${hourLabel(shown.hour)} · ${shown.players} players`
          : "No bookings yet in the last 90 days."}
      </Text>

      {cellW > 0
        ? WEEKDAY_SHORT.map((day, row) => (
            <View key={day} style={styles.row}>
              <Text style={[styles.dayLabel, { width: LABEL_W }]}>{day}</Text>
              {hours.map((hour, col) => {
                const dow = row + 1;
                const count = players.get(`${dow}-${hour}`) ?? 0;
                const isPicked = picked?.dow === dow && picked.hour === hour;
                return (
                  <Animated.View
                    key={hour}
                    // The wave: each box starts a little after the one above / left of it.
                    entering={FadeIn.delay((row + col) * 22).duration(300).easing(Easing.out(Easing.cubic))}
                    style={{ width: cellW, height: cellH, padding: GAP / 2 }}
                  >
                    <Pressable
                      onPress={() => setPicked(isPicked ? null : { dow, hour, players: count })}
                      style={[
                        styles.cell,
                        count > 0
                          ? { backgroundColor: colors.accent, opacity: 0.18 + 0.82 * (count / max) }
                          : styles.cellEmpty,
                        isPicked && styles.cellPicked,
                      ]}
                      accessibilityLabel={`${day} ${hourLabel(hour)}: ${count} players`}
                    />
                  </Animated.View>
                );
              })}
            </View>
          ))
        : null}

      {/* Hour labels under the grid, every 3 hours. */}
      {cellW > 0 ? (
        <View style={[styles.row, { paddingLeft: LABEL_W }]}>
          {hours.map((hour, i) =>
            i % 3 === 0 ? (
              <Text key={hour} numberOfLines={1} style={[styles.hourLabel, { width: cellW * 3 }]}>
                {hourLabel(hour)}
              </Text>
            ) : null
          )}
        </View>
      ) : null}

      <View style={styles.legend}>
        <Text style={styles.legendText}>Quiet</Text>
        {[0.18, 0.45, 0.72, 1].map((o) => (
          <View key={o} style={[styles.legendBox, { opacity: o }]} />
        ))}
        <Text style={styles.legendText}>Busy</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 0,
  },
  readout: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "800",
    marginBottom: spacing.sm,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
  },
  dayLabel: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
  cell: {
    flex: 1,
    borderRadius: 4,
  },
  cellEmpty: {
    backgroundColor: colors.border,
  },
  cellPicked: {
    borderColor: colors.text,
    borderWidth: 2,
    opacity: 1,
  },
  hourLabel: {
    color: colors.textMuted,
    fontSize: 10,
    marginTop: spacing.xs,
  },
  legend: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  legendText: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  legendBox: {
    width: 14,
    height: 14,
    borderRadius: radius.sm / 2,
    backgroundColor: colors.accent,
  },
});
