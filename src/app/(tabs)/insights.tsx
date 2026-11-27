import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";

import { Appear } from "@/components/appear";
import { PrimaryButton } from "@/components/form/primary-button";
import { BusiestDays } from "@/components/insights/busiest-days";
import { EarningsBars } from "@/components/insights/earnings-bars";
import { ExpensesSection } from "@/components/insights/expenses-section";
import { Heatmap } from "@/components/insights/heatmap";
import { OccupancyBar } from "@/components/insights/occupancy-bar";
import { PeriodCards } from "@/components/insights/period-cards";
import { ProfitSection } from "@/components/insights/profit-section";
import { SectionCard } from "@/components/insights/section-card";
import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { fetchInsights, type Insights } from "@/lib/insights";
import { fetchMyTurfs, type MyTurf } from "@/lib/owner";
import { formatRupees } from "@/lib/pricing";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// "2026-11-28" -> "28 Nov"
function shortDate(key: string): string {
  const [, m, d] = key.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]}`;
}

export default function InsightsScreen() {
  const [turfs, setTurfs] = useState<MyTurf[] | null>(null);
  const [turfId, setTurfId] = useState<string | null>(null); // null = all my turfs
  const [data, setData] = useState<Insights | null>(null);
  const [dataFor, setDataFor] = useState("all"); // which turf `data` belongs to
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const [profitKey, setProfitKey] = useState(0); // bumps when expenses change

  // My turfs, refreshed whenever the tab comes into view.
  useFocusEffect(
    useCallback(() => {
      fetchMyTurfs()
        .then(setTurfs)
        .catch((e: Error) => setError(e.message));
      setReloadCount((n) => n + 1);
    }, [])
  );

  // The numbers for the picked turf (or all of them).
  useEffect(() => {
    if (reloadCount === 0) return;
    let ignore = false;
    fetchInsights(turfId)
      .then((result) => {
        if (ignore) return;
        setData(result);
        setDataFor(turfId ?? "all");
        setError(null);
      })
      .catch((e: Error) => {
        if (!ignore) setError(e.message);
      })
      .finally(() => {
        if (!ignore) {
          setLoading(false);
          setRefreshing(false);
        }
      });
    return () => {
      ignore = true;
    };
  }, [turfId, reloadCount]);

  function pickTurf(id: string | null) {
    if (id === turfId) return;
    setLoading(true);
    setTurfId(id);
  }

  if (!turfs || (!data && !error)) {
    return <ActivityIndicator style={styles.centre} size="large" color={colors.accent} />;
  }
  if (turfs.length === 0) {
    return (
      <View style={styles.centre}>
        <MaterialCommunityIcons name="chart-bar" size={56} color={colors.textMuted} />
        <Text style={styles.emptyTitle}>No turfs yet</Text>
        <Text style={styles.muted}>List a turf and your earnings, busy hours and profit will show up here.</Text>
        <View style={styles.cta}>
          <PrimaryButton title="+ List a turf" onPress={() => router.push("/list-turf")} />
        </View>
      </View>
    );
  }

  const choices: { id: string | null; name: string }[] = [{ id: null, name: "All turfs" }, ...turfs];

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={colors.accent}
          colors={[colors.accent]}
          onRefresh={() => {
            setRefreshing(true);
            setReloadCount((n) => n + 1);
            setProfitKey((n) => n + 1);
          }}
        />
      }
    >
      {/* Turf picker: All + each turf (only when you have more than one). */}
      {turfs.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.turfRow}>
          {choices.map((t) => (
            <PressableScale
              key={t.id ?? "all"}
              onPress={() => pickTurf(t.id)}
              style={[styles.turfChip, t.id === turfId && styles.turfChipOn]}
            >
              <Text style={[styles.turfChipText, t.id === turfId && styles.turfChipTextOn]} numberOfLines={1}>
                {t.name}
              </Text>
            </PressableScale>
          ))}
        </ScrollView>
      ) : (
        <Text style={styles.turfName}>{turfs[0].name}</Text>
      )}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {data ? (
        // key: when another turf's numbers arrive everything re-mounts, so the cards,
        // bars and heatmap wave play again. The old numbers stay dimmed until then.
        <View key={dataFor} style={[styles.sections, loading && styles.dimmed]}>
          <PeriodCards periods={data.periods} />

          <SectionCard index={3} title="Occupancy" subtitle="Hours that had a booking · last 30 days">
            <OccupancyBar booked={data.occupancy.booked_hours} total={data.occupancy.total_hours} />
          </SectionCard>

          <SectionCard index={4} title="Peak hours" subtitle="Players per weekday and hour · last 90 days + upcoming">
            <Heatmap cells={data.heatmap} open={data.hours.open} close={data.hours.close} />
          </SectionCard>

          <SectionCard index={5} title="Busiest days" subtitle="Players per weekday · last 90 days + upcoming">
            <BusiestDays days={data.busiest_days} />
          </SectionCard>

          <SectionCard index={6} title="Daily earnings" subtitle="Last 30 days · tap a bar">
            <EarningsBars bars={data.daily.map((d) => ({ key: d.day, label: shortDate(d.day), value: d.earnings }))} />
          </SectionCard>

          <SectionCard index={7} title="Monthly earnings" subtitle="Last 12 months · tap a bar">
            <EarningsBars bars={data.monthly.map((m) => ({ key: m.month, label: m.label, value: m.earnings }))} />
          </SectionCard>

          {turfId === null && turfs.length > 1 ? (
            <Appear index={8} style={styles.topTurf}>
              <MaterialCommunityIcons name="trophy" size={28} color={colors.onAccent} />
              <View style={styles.flex1}>
                <Text style={styles.topLabel}>TOP TURF · LAST 30 DAYS</Text>
                <Text style={styles.topName} numberOfLines={1}>
                  {data.top_turf ? data.top_turf.name : "No bookings yet"}
                </Text>
              </View>
              {data.top_turf ? (
                <View style={styles.topRight}>
                  <Text style={styles.topAmount}>{formatRupees(data.top_turf.earnings)}</Text>
                  <Text style={styles.topLabel}>{data.top_turf.bookings} bookings</Text>
                </View>
              ) : null}
            </Appear>
          ) : null}

          <SectionCard index={9} title="Profit / loss" subtitle="Earnings minus expenses">
            <ProfitSection turfId={turfId} reloadKey={profitKey} />
          </SectionCard>

          <SectionCard index={10} title="Expenses" subtitle="Only you can see these">
            <ExpensesSection turfs={turfs} turfId={turfId} onChanged={() => setProfitKey((n) => n + 1)} />
          </SectionCard>

          <Text style={styles.footnote}>
            Earnings count paid bookings on the day of the game (cancelled and refunded ones don&apos;t count).
          </Text>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  sections: {
    gap: spacing.lg,
  },
  dimmed: {
    opacity: 0.5,
  },
  centre: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
    gap: spacing.sm,
  },
  cta: {
    alignSelf: "stretch",
    marginTop: spacing.lg,
  },
  flex1: {
    flex: 1,
  },
  turfRow: {
    gap: spacing.sm,
  },
  turfChip: {
    maxWidth: 200,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  turfChipOn: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  turfChipText: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "700",
  },
  turfChipTextOn: {
    color: colors.onAccent,
  },
  turfName: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "900",
  },
  topTurf: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.accent,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  topLabel: {
    color: colors.onAccent,
    fontSize: fontSize.sm,
    fontWeight: "800",
    letterSpacing: 1,
    opacity: 0.7,
  },
  topName: {
    color: colors.onAccent,
    fontSize: fontSize.xl,
    fontWeight: "900",
  },
  topRight: {
    alignItems: "flex-end",
  },
  topAmount: {
    color: colors.onAccent,
    fontSize: fontSize.xl,
    fontWeight: "900",
  },
  emptyTitle: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "800",
  },
  muted: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    textAlign: "center",
  },
  footnote: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    textAlign: "center",
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.md,
  },
});
