import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";

import { Appear } from "@/components/appear";
import { DateChips } from "@/components/date-chips";
import { SlotRow } from "@/components/slot-row";
import { TurfPhotos } from "@/components/turf-photos";
import { SPORT_ICONS, SPORT_LABELS } from "@/constants/sports";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { fetchSlotsForDay, type Slot } from "@/lib/slots";
import { nextDays, type DayOption } from "@/lib/time";
import { fetchTurfDetails, type TurfDetails } from "@/lib/turfs";

export default function TurfScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  const [turf, setTurf] = useState<TurfDetails | null>(null);
  const [turfLoading, setTurfLoading] = useState(true);
  const [turfError, setTurfError] = useState<string | null>(null);

  const [days] = useState(() => nextDays(7));
  const [selectedDay, setSelectedDay] = useState<DayOption>(days[0]);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(true);
  const [slotsError, setSlotsError] = useState<string | null>(null);

  // Load the turf once.
  useEffect(() => {
    fetchTurfDetails(id)
      .then(setTurf)
      .catch((e: Error) => setTurfError(e.message))
      .finally(() => setTurfLoading(false));
  }, [id]);

  // Coming back to this screen (e.g. after booking) re-loads the slots quietly,
  // so a slot you just booked shows as taken. Live updates come in Step 5.
  const [refreshCount, setRefreshCount] = useState(0);
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false; // the effect below already loads on first open
        return;
      }
      setRefreshCount((n) => n + 1);
    }, [])
  );

  // Load slots whenever the chosen day changes (or the screen is focused again).
  useEffect(() => {
    // If the user taps another day before this request finishes, ignore the old answer.
    let ignore = false;
    fetchSlotsForDay(id, selectedDay.startIso, selectedDay.endIso)
      .then((rows) => {
        if (!ignore) {
          setSlots(rows);
          setSlotsError(null);
        }
      })
      .catch((e: Error) => {
        if (!ignore) setSlotsError(e.message);
      })
      .finally(() => {
        if (!ignore) setSlotsLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [id, selectedDay, refreshCount]);

  function chooseDay(day: DayOption) {
    if (day.key === selectedDay.key) return;
    setSlotsLoading(true);
    setSelectedDay(day);
  }

  if (turfLoading) {
    return <ActivityIndicator style={styles.centre} size="large" color={colors.accent} />;
  }
  if (turfError || !turf) {
    return (
      <View style={styles.centre}>
        <Text style={styles.errorText}>{turfError ?? "Turf not found."}</Text>
      </View>
    );
  }

  const cap = turf.max_players + turf.max_extra_players;
  const size = `${Number(turf.length_m)} x ${Number(turf.width_m)} m`;
  const area = `${Math.round(Number(turf.area_sqm))} m²`;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: turf.name }} />

      <Appear index={0}>
        <TurfPhotos paths={turf.photo_paths} />
      </Appear>

      {/* Name, address, tags */}
      <Appear index={1} style={styles.section}>
        <Text style={styles.name}>{turf.name}</Text>
        <View style={styles.inline}>
          <MaterialCommunityIcons name="map-marker" size={16} color={colors.textMuted} />
          <Text style={styles.address}>{turf.address}</Text>
        </View>
        <View style={styles.tagRow}>
          {turf.sports.map((sport) => (
            <View key={sport} style={styles.tag}>
              <MaterialCommunityIcons name={SPORT_ICONS[sport]} size={16} color={colors.accent} />
              <Text style={styles.tagText}>{SPORT_LABELS[sport]}</Text>
            </View>
          ))}
          <View style={styles.tag}>
            <MaterialCommunityIcons
              name={turf.is_outdoor ? "weather-sunny" : "home-roof"}
              size={16}
              color={colors.textMuted}
            />
            <Text style={styles.tagText}>{turf.is_outdoor ? "Outdoor" : "Indoor"}</Text>
          </View>
          <View style={styles.tag}>
            <MaterialCommunityIcons name="ruler-square" size={16} color={colors.textMuted} />
            <Text style={styles.tagText}>
              {size} · {area}
            </Text>
          </View>
        </View>
      </Appear>

      {/* Pricing: big bold numbers */}
      <Appear index={2} style={styles.statGrid}>
        <Stat value={`₹${turf.price_per_person}`} label="per person" highlight />
        <Stat value={String(turf.max_players)} label="max players" />
        <Stat value={`₹${turf.extra_player_price}`} label="per extra player" />
        <Stat value={String(turf.max_extra_players)} label="max extra players" />
      </Appear>

      {/* Coming later: rating + reviews (Step 15), "Documents checked" badge (Step 18),
          map + Navigate (Step 7), Updates (Step 17), tournaments (Step 16),
          Report this turf (Step 8), rain chance for outdoor turfs (Step 15). */}

      {/* Dates and slots */}
      <Appear index={3} style={styles.section}>
        <Text style={styles.heading}>Pick a date</Text>
        <DateChips days={days} selectedKey={selectedDay.key} onSelect={chooseDay} />
      </Appear>

      <View style={styles.slotList}>
        {slotsLoading ? (
          <ActivityIndicator color={colors.accent} style={styles.slotsSpinner} />
        ) : slotsError ? (
          <Text style={styles.errorText}>{`Couldn't load slots: ${slotsError}`}</Text>
        ) : slots.length === 0 ? (
          <Text style={styles.muted}>No more slots on this day.</Text>
        ) : (
          // New day = new slot ids = new rows, so the stagger replays on every date change.
          slots.map((slot, index) => (
            <Appear key={slot.id} index={index}>
              <SlotRow slot={slot} cap={cap} />
            </Appear>
          ))
        )}
      </View>
    </ScrollView>
  );
}

function Stat({ value, label, highlight }: { value: string; label: string; highlight?: boolean }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, highlight && styles.statValueHighlight]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.xl,
  },
  centre: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  section: {
    gap: spacing.sm,
  },
  name: {
    color: colors.text,
    fontSize: fontSize.xxl,
    fontWeight: "900",
  },
  inline: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.xs,
  },
  address: {
    flex: 1,
    color: colors.textMuted,
    fontSize: fontSize.md,
  },
  tagRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  tag: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  tagText: {
    color: colors.text,
    fontSize: fontSize.sm,
  },
  statGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  stat: {
    flexBasis: "48%", // two per row with the gap
    flexGrow: 1,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  statValue: {
    color: colors.text,
    fontSize: fontSize.xxl,
    fontWeight: "900",
  },
  statValueHighlight: {
    color: colors.accent,
  },
  statLabel: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    marginTop: 2,
  },
  heading: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "800",
  },
  slotList: {
    gap: spacing.sm,
  },
  slotsSpinner: {
    marginVertical: spacing.xl,
  },
  muted: {
    color: colors.textMuted,
    fontSize: fontSize.md,
  },
  errorText: {
    color: colors.danger,
    fontSize: fontSize.md,
    textAlign: "center",
  },
});
