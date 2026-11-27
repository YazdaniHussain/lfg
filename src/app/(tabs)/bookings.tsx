import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";

import { Appear } from "@/components/appear";
import { DateChips } from "@/components/date-chips";
import { PrimaryButton } from "@/components/form/primary-button";
import { SlotBookingsCard } from "@/components/owner/slot-bookings-card";
import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { fetchTurfBookings, type SlotBookings, type TurfBookingRow } from "@/lib/games";
import { fetchMyTurfs, type MyTurf } from "@/lib/owner";
import { formatRupees } from "@/lib/pricing";
import { nextDays, type DayOption } from "@/lib/time";
import { useCountUp } from "@/lib/use-count-up";

// 3 days back (to mark no-shows) through 6 days ahead.
const DAYS = nextDays(10, -3);
const TODAY = DAYS[3];

export default function OwnerBookingsScreen() {
  const [turfs, setTurfs] = useState<MyTurf[]>([]);
  const [turfId, setTurfId] = useState<string | null>(null);
  const [day, setDay] = useState<DayOption>(TODAY);
  const [slots, setSlots] = useState<SlotBookings[]>([]);
  const [loadingTurfs, setLoadingTurfs] = useState(true);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const [loadedAt, setLoadedAt] = useState(0); // when the list was fetched: decides Arrived vs No-show

  // My turfs (refreshed each time the tab comes into view).
  useFocusEffect(
    useCallback(() => {
      fetchMyTurfs()
        .then((rows) => {
          setTurfs(rows);
          setTurfId((current) => current ?? rows[0]?.id ?? null);
        })
        .catch((e: Error) => setError(e.message))
        .finally(() => setLoadingTurfs(false));
      setReloadCount((n) => n + 1); // also refresh the bookings list
    }, [])
  );

  // Bookings for the chosen turf + day.
  useEffect(() => {
    if (!turfId) return;
    let ignore = false;
    fetchTurfBookings(turfId, day.key)
      .then((rows) => {
        if (!ignore) {
          setSlots(rows);
          setLoadedAt(Date.now());
          setError(null);
        }
      })
      .catch((e: Error) => {
        if (!ignore) setError(e.message);
      })
      .finally(() => {
        if (!ignore) {
          setLoadingSlots(false);
          setRefreshing(false);
        }
      });
    return () => {
      ignore = true;
    };
  }, [turfId, day, reloadCount]);

  // Update one booking in place after Arrived / No-show.
  function onChanged(bookingId: string, changes: Partial<TurfBookingRow>) {
    setSlots((list) =>
      list.map((s) => ({
        ...s,
        bookings: s.bookings.map((b) => (b.booking_id === bookingId ? { ...b, ...changes } : b)),
      }))
    );
  }

  const dayTotal = slots.reduce((sum, s) => sum + s.total, 0);
  const players = slots.reduce((sum, s) => sum + s.bookings.reduce((p, b) => p + b.players, 0), 0);
  const bookingsCount = slots.reduce((n, s) => n + s.bookings.length, 0);
  const shownTotal = useCountUp(dayTotal);

  if (loadingTurfs) {
    return <ActivityIndicator style={styles.centre} size="large" color={colors.accent} />;
  }
  if (turfs.length === 0) {
    return (
      <View style={styles.centre}>
        <MaterialCommunityIcons name="clipboard-text-outline" size={56} color={colors.textMuted} />
        <Text style={styles.emptyTitle}>No turfs yet</Text>
        <Text style={styles.muted}>List a turf and its bookings will show up here.</Text>
        <View style={styles.cta}>
          <PrimaryButton title="+ List a turf" onPress={() => router.push("/list-turf")} />
        </View>
      </View>
    );
  }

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
          }}
        />
      }
    >
      {/* Turf picker (only when you have more than one). */}
      {turfs.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.turfRow}>
          {turfs.map((t) => (
            <PressableScale
              key={t.id}
              onPress={() => {
                setLoadingSlots(true);
                setTurfId(t.id);
              }}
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

      <DateChips
        days={DAYS}
        selectedKey={day.key}
        onSelect={(d) => {
          setLoadingSlots(true);
          setDay(d);
        }}
      />

      {/* Day summary with a rolling total. */}
      <Appear index={0} style={styles.summary}>
        <View>
          <Text style={styles.summaryLabel}>{day.label.toUpperCase()} · TOTAL</Text>
          <Text style={styles.summaryTotal}>{formatRupees(shownTotal)}</Text>
        </View>
        <View style={styles.summaryRight}>
          <Text style={styles.summaryStat}>{bookingsCount} bookings</Text>
          <Text style={styles.summaryStat}>{players} players</Text>
        </View>
      </Appear>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {loadingSlots ? (
        <ActivityIndicator color={colors.accent} style={styles.spinner} />
      ) : slots.length === 0 ? (
        <Text style={styles.mutedCentre}>No bookings on this day yet.</Text>
      ) : (
        // key: a new day re-mounts the cards so they stagger in again.
        <View key={`${turfId}-${day.key}`} style={styles.list}>
          {slots.map((s, i) => (
            <Appear key={s.slotId} index={i}>
              <SlotBookingsCard slot={s} ended={new Date(s.endsAt).getTime() < loadedAt} onChanged={onChanged} />
            </Appear>
          ))}
        </View>
      )}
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
  summary: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    backgroundColor: colors.card,
    borderColor: colors.accent,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  summaryLabel: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "800",
    letterSpacing: 1.5,
  },
  summaryTotal: {
    color: colors.accent,
    fontSize: 40,
    fontWeight: "900",
  },
  summaryRight: {
    alignItems: "flex-end",
    gap: 2,
  },
  summaryStat: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "700",
  },
  list: {
    gap: spacing.md,
  },
  spinner: {
    marginTop: spacing.xl,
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
  mutedCentre: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    textAlign: "center",
    marginTop: spacing.xl,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.md,
  },
});
