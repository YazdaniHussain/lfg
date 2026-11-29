import { MaterialCommunityIcons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";

import { Appear } from "@/components/appear";
import { MonthBars } from "@/components/stats/month-bars";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import type { MyStats } from "@/lib/stats";
import { useCountUp } from "@/lib/use-count-up";

// The player's stats: big rolling numbers, the streak, favourite turf, 6-month bars.
// aboutSomeoneElse: wording for another player's profile page.
export function StatsCard({ stats, aboutSomeoneElse = false }: { stats: MyStats; aboutSomeoneElse?: boolean }) {
  const games = useCountUp(stats.games_played, 700);
  const hours = useCountUp(Math.round(stats.hours_played), 700);
  const streak = useCountUp(stats.weekly_streak, 700);

  return (
    <View style={styles.wrapper}>
      <Appear index={1} style={styles.grid}>
        <Big value={String(games)} label="games played" />
        <Big value={String(hours)} label="hours played" />
        <Big value={String(stats.upcoming)} label="upcoming" />
      </Appear>

      <Appear index={2} style={[styles.streak, stats.weekly_streak > 0 && styles.streakOn]}>
        <Text style={styles.flame}>{stats.weekly_streak > 0 ? "🔥" : "🧊"}</Text>
        <View style={styles.streakText}>
          <Text style={[styles.streakNumber, stats.weekly_streak > 0 && styles.onAccent]}>
            {streak}-week streak
          </Text>
          <Text style={[styles.streakHint, stats.weekly_streak > 0 && styles.onAccent]}>
            {aboutSomeoneElse
              ? stats.weekly_streak > 0
                ? `Played every week for ${stats.weekly_streak} ${stats.weekly_streak === 1 ? "week" : "weeks"}.`
                : "No streak right now."
              : stats.weekly_streak > 0
                ? "Play once this week to keep it going."
                : "Play once this week to start a streak."}
          </Text>
        </View>
      </Appear>

      {stats.favourite_turf ? (
        <Appear index={3} style={styles.favourite}>
          <MaterialCommunityIcons name="heart" size={20} color={colors.accent} />
          <Text style={styles.favouriteText} numberOfLines={1}>
            <Text style={styles.muted}>Favourite turf </Text>
            {stats.favourite_turf}
          </Text>
          <Text style={styles.muted}>{stats.favourite_turf_games}×</Text>
        </Appear>
      ) : !aboutSomeoneElse && stats.games_played > 0 ? (
        // Favourite = the turf you keep going back to (2+ games there; recent games count more).
        <Appear index={3} style={styles.favourite}>
          <MaterialCommunityIcons name="heart-outline" size={20} color={colors.textMuted} />
          <Text style={[styles.favouriteText, styles.muted]} numberOfLines={2}>
            Keep coming back to a turf and it becomes your favourite.
          </Text>
        </Appear>
      ) : null}

      <Appear index={4} style={styles.chartCard}>
        <Text style={styles.chartTitle}>GAMES PER MONTH</Text>
        <MonthBars months={stats.per_month ?? []} />
      </Appear>
    </View>
  );
}

function Big({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.big}>
      <Text style={styles.bigValue}>{value}</Text>
      <Text style={styles.bigLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.md,
  },
  grid: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  big: {
    flex: 1,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  bigValue: {
    color: colors.text,
    fontSize: 34,
    fontWeight: "900",
  },
  bigLabel: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  streak: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  streakOn: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  flame: {
    fontSize: 36,
  },
  streakText: {
    flex: 1,
    gap: 2,
  },
  streakNumber: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "900",
  },
  streakHint: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  onAccent: {
    color: colors.onAccent,
  },
  favourite: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  favouriteText: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  muted: {
    color: colors.textMuted,
    fontWeight: "400",
  },
  chartCard: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  chartTitle: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "800",
    letterSpacing: 1.5,
  },
});
