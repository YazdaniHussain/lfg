import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, FadeInDown } from "react-native-reanimated";

import { SpotsStepper } from "@/components/booking/spots-stepper";
import { DateChips } from "@/components/date-chips";
import { PrimaryButton } from "@/components/form/primary-button";
import { PressableScale } from "@/components/pressable-scale";
import { SportChips } from "@/components/sport-chips";
import { Stars } from "@/components/stars";
import { SPORT_LABELS, SPORTS } from "@/constants/sports";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { formatKm } from "@/lib/distance";
import { findSlots, sortResults, type FindResult, type FindSort } from "@/lib/find";
import { formatRupees } from "@/lib/pricing";
import { formatClock, nextDays, type DayOption } from "@/lib/time";
import { formatHour } from "@/lib/turf-form";
import type { Sport } from "@/lib/turfs";

const DAYS = nextDays(14); // the whole booking window: slots always exist 14 days ahead (036)
const HOURS = Array.from({ length: 19 }, (_, i) => i + 5); // 5 AM .. 11 PM
const HOUR_MS = 3600 * 1000;
const SORTS: { value: FindSort; label: string; icon: string }[] = [
  { value: "nearest", label: "Nearest", icon: "map-marker-distance" },
  { value: "perPerson", label: "Cheapest per person", icon: "account-cash-outline" },
  { value: "wholeTurf", label: "Cheapest whole turf", icon: "cash-multiple" },
  { value: "rating", label: "Top rated", icon: "star-outline" },
  { value: "spots", label: "Most spots", icon: "account-group-outline" },
];

// Find a game: pick the sport, day, time and how many of you, and see every
// turf that has room, live from the database. Tap one to book or join with
// your group size already filled in.
export default function FindScreen() {
  const params = useLocalSearchParams<{ sport?: Sport }>();
  const { profile, session } = useAuth();

  const [sport, setSport] = useState<Sport>(params.sport && SPORTS.includes(params.sport) ? params.sport : "cricket");
  const [day, setDay] = useState<DayOption>(DAYS[0]);
  const [hour, setHour] = useState<number | null>(null); // null = any time
  const [players, setPlayers] = useState(1);
  const [hours, setHours] = useState(1); // how long: 1, 2 or 3 hours in a row
  const [sort, setSort] = useState<FindSort>("nearest");
  const [results, setResults] = useState<FindResult[] | null>(null);
  const [usingFallback, setUsingFallback] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [reload, setReload] = useState(0);
  // Results appear only after "Show games"; after that they follow the filters live.
  const [applied, setApplied] = useState(false);

  // The time window being searched: the whole day, or one hour of it.
  const dayStart = new Date(day.startIso).getTime();
  const fromIso = hour === null ? day.startIso : new Date(dayStart + hour * HOUR_MS).toISOString();
  const toIso = hour === null ? day.endIso : new Date(dayStart + (hour + 1) * HOUR_MS).toISOString();

  // Search once "Show games" was tapped, then again whenever a filter changes.
  useEffect(() => {
    if (!applied) return;
    let ignore = false;
    findSlots({ sport, fromIso, toIso, players, hours, gender: profile?.gender, userId: session?.user.id })
      .then((found) => {
        if (ignore) return;
        setResults(found.results);
        setUsingFallback(found.usingFallback);
        setError(null);
      })
      .catch((e: Error) => {
        if (!ignore) setError(e.message);
      })
      .finally(() => {
        if (!ignore) setRefreshing(false);
      });
    return () => {
      ignore = true;
    };
  }, [applied, sport, fromIso, toIso, players, hours, profile?.gender, session?.user.id, reload]);

  const sorted = applied && results ? sortResults(results, sort) : [];
  const open = sorted.filter((r) => r.action !== "none");

  function openResult(r: FindResult) {
    if (r.slotIds.length > 1) {
      // 2-3 hours: the whole turf for all of them, booked together.
      router.push({ pathname: "/book-hours", params: { slots: r.slotIds.join(","), players: String(players), sport } });
    } else if (r.action === "book") {
      router.push({ pathname: "/book/[slotId]", params: { slotId: r.slot.id, players: String(players), sport } });
    } else if (r.action === "join") {
      router.push({ pathname: "/join/[slotId]", params: { slotId: r.slot.id, players: String(players) } });
    }
  }

  const filters = (
    <View style={styles.filters}>
      <SportChips slide options={SPORTS} selected={[sport]} onPress={(s) => s !== "all" && setSport(s)} />
      <DateChips days={DAYS} selectedKey={day.key} onSelect={setDay} />

      {/* Time: any, or one hour. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        <Chip label="Any time" on={hour === null} onPress={() => setHour(null)} />
        {HOURS.map((h) => (
          <Chip key={h} label={formatHour(h)} on={hour === h} onPress={() => setHour(h)} />
        ))}
      </ScrollView>

      {/* How long: 2-3 hours = back-to-back free hours, booked as the whole turf. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        {[1, 2, 3].map((h) => (
          <Chip key={h} label={h === 1 ? "1 hour" : `${h} hours`} icon="timer-outline" on={hours === h} onPress={() => setHours(h)} />
        ))}
      </ScrollView>

      {/* Label above the counter: side by side is wider than a phone screen. */}
      <View style={styles.playersBox}>
        <Text style={styles.label}>How many of you?</Text>
        <SpotsStepper value={players} min={1} max={30} onChange={setPlayers} caption={players === 1 ? "just me" : "players"} />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        {SORTS.map((s) => (
          <Chip key={s.value} label={s.label} icon={s.icon} on={sort === s.value} onPress={() => setSort(s.value)} />
        ))}
      </ScrollView>

      {/* Before searching: just the button. After: how many options were found. */}
      {!applied ? (
        <PrimaryButton title="Show games" onPress={() => setApplied(true)} />
      ) : (
        <Animated.Text entering={FadeInDown.duration(220)} style={styles.summary}>
          {results
            ? `${open.length} ${open.length === 1 ? "option" : "options"} · ${SPORT_LABELS[sport]} · ${day.label}${hour === null ? "" : ` · ${formatHour(hour)}`}${hours > 1 ? ` · ${hours} hours` : ""}`
            : "Searching..."}
          {usingFallback ? "  (distances from Anantapur)" : ""}
        </Animated.Text>
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.content}
      data={sorted}
      keyExtractor={(r) => r.slot.id}
      ListHeaderComponent={filters}
      refreshControl={
        <RefreshControl
          enabled={applied}
          refreshing={refreshing}
          tintColor={colors.accent}
          colors={[colors.accent]}
          onRefresh={() => {
            setRefreshing(true);
            setReload((n) => n + 1);
          }}
        />
      }
      ListEmptyComponent={
        !applied ? undefined : results ? (
          <View style={styles.empty}>
            <MaterialCommunityIcons name="magnify-close" size={44} color={colors.textMuted} />
            <Text style={styles.muted}>
              {hours > 1
                ? `No turf is free for ${hours} hours in a row ${hour === null ? "on this day" : "from this time"}. Try 1 hour, or another time.`
                : `No ${SPORT_LABELS[sport].toLowerCase()} slots ${hour === null ? "on this day" : "at this time"}. Try another time or day.`}
            </Text>
          </View>
        ) : (
          <ActivityIndicator color={colors.accent} style={styles.spinner} />
        )
      }
      renderItem={({ item, index }) => (
        // key includes the filters, so changing any filter replays the slide-in.
        <Animated.View
          key={`${item.slot.id}-${sort}-${players}-${hours}`}
          entering={FadeInDown.delay(Math.min(index, 8) * 40)
            .duration(260)
            .easing(Easing.out(Easing.cubic))}
        >
          <ResultCard r={item} players={players} onPress={() => openResult(item)} />
        </Animated.View>
      )}
    />
  );
}

function ResultCard({ r, players, onPress }: { r: FindResult; players: number; onPress: () => void }) {
  const usable = r.action !== "none";
  return (
    <PressableScale
      style={[styles.card, !usable && styles.cardOff, usable && r.fits && styles.cardFits]}
      onPress={onPress}
      disabled={!usable}
    >
      <View style={styles.timeBox}>
        <Text style={styles.time}>{formatClock(r.slot.starts_at).replace(":00", "")}</Text>
        {r.slotIds.length > 1 ? <Text style={styles.timeTo}>to {formatClock(r.endsAt).replace(":00", "")}</Text> : null}
      </View>
      <View style={styles.flex1}>
        <Text style={styles.turf} numberOfLines={1}>
          {r.turf.name}
        </Text>
        <View style={styles.metaRow}>
          <Text style={styles.meta}>{formatKm(r.km)}</Text>
          {r.rating !== null ? (
            <>
              <Stars value={r.rating} size={11} />
              <Text style={styles.meta}>{r.rating.toFixed(1)}</Text>
            </>
          ) : null}
          <Text style={styles.meta}>· {r.turf.is_outdoor ? "Outdoor" : "Indoor"}</Text>
        </View>
        <Text style={[styles.note, !usable && styles.noteOff]} numberOfLines={2}>
          {r.note}
        </Text>
      </View>
      {usable ? (
        <View style={[styles.fit, !r.fits && styles.fitNo]}>
          <MaterialCommunityIcons
            name={r.fits ? "check-circle" : "alert-circle-outline"}
            size={14}
            color={r.fits ? colors.onAccent : colors.danger}
          />
          <Text style={[styles.fitText, !r.fits && styles.fitTextNo]}>
            {r.fits ? (players === 1 ? "Fits you" : `Fits ${players}`) : `Only ${r.spotsOpen}`}
          </Text>
          {r.fits && r.perPerson > 0 && players > 1 ? <Text style={styles.fitSub}>{formatRupees(r.perPerson * players)}</Text> : null}
        </View>
      ) : null}
    </PressableScale>
  );
}

function Chip(props: { label: string; icon?: string; on: boolean; onPress: () => void }) {
  const { label, icon, on, onPress } = props;
  return (
    <PressableScale style={[styles.chip, on && styles.chipOn]} onPress={onPress}>
      {icon ? (
        <MaterialCommunityIcons
          name={icon as keyof typeof MaterialCommunityIcons.glyphMap}
          size={15}
          color={on ? colors.onAccent : colors.textMuted}
        />
      ) : null}
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.sm,
    paddingBottom: spacing.xxl,
  },
  filters: {
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  chipRow: {
    gap: spacing.sm,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  chipOn: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  chipText: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
  chipTextOn: {
    color: colors.onAccent,
  },
  playersBox: {
    gap: spacing.sm,
  },
  label: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  flex1: {
    flex: 1,
  },
  summary: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  cardFits: {
    borderColor: colors.accent,
  },
  cardOff: {
    opacity: 0.45,
  },
  timeBox: {
    width: 64,
    alignItems: "center",
  },
  time: {
    color: colors.accent,
    fontSize: fontSize.lg,
    fontWeight: "900",
  },
  timeTo: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
  turf: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "800",
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  meta: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  note: {
    color: colors.accent,
    fontSize: fontSize.sm,
    fontWeight: "700",
    marginTop: 2,
  },
  noteOff: {
    color: colors.textMuted,
  },
  fit: {
    alignItems: "center",
    gap: 2,
    backgroundColor: colors.accent,
    borderRadius: radius.md,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    minWidth: 64,
  },
  fitNo: {
    backgroundColor: colors.dangerSurface,
  },
  fitText: {
    color: colors.onAccent,
    fontSize: fontSize.sm,
    fontWeight: "900",
  },
  fitTextNo: {
    color: colors.danger,
  },
  fitSub: {
    color: colors.onAccent,
    fontSize: 10,
    fontWeight: "700",
  },
  empty: {
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xxl,
  },
  muted: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    textAlign: "center",
  },
  spinner: {
    marginTop: spacing.xl,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.md,
  },
});
