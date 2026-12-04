import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";

import { Appear } from "@/components/appear";
import { CallOwnerButton, MessageButton } from "@/components/chat/chat-buttons";
import { DateChips } from "@/components/date-chips";
import { LiveDot } from "@/components/live-dot";
import { TurfMap } from "@/components/map/turf-map";
import { PressableScale } from "@/components/pressable-scale";
import { ReportTurf } from "@/components/report-turf";
import { TurfReviews } from "@/components/reviews/turf-reviews";
import { TurfUpdates } from "@/components/posts/turf-updates";
import { TournamentCard } from "@/components/tournaments/tournament-card";
import { OwnerLink } from "@/components/owner-link";
import { TurfTaggedPosts } from "@/components/feed/posts-section";
import { DocsCheckedBadge } from "@/components/owner/docs-badge";
import { TurfFollowButton } from "@/components/turf-follow-button";
import { SlotRow } from "@/components/slot-row";
import { TurfPhotos } from "@/components/turf-photos";
import { SPORT_ICONS, SPORT_LABELS } from "@/constants/sports";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { useLiveSlots } from "@/lib/live-slots";
import { openDirections } from "@/lib/navigation";
import { formatRupees } from "@/lib/pricing";
import { canSeeSlot, fetchClosedDays, fetchMySlotIds, fetchSlotsForDay, type Slot } from "@/lib/slots";
import { nextDays, type DayOption } from "@/lib/time";
import { fetchTurfPosts, type TurfPost } from "@/lib/posts";
import { fetchTournaments, useLiveTournaments, type Tournament } from "@/lib/tournaments";
import { ruleFor } from "@/lib/sport-rules";
import { rainAt, useRain } from "@/lib/weather";
import { fetchTurfDetails, type TurfDetails } from "@/lib/turfs";

export default function TurfScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, profile } = useAuth();
  const userId = session?.user.id ?? null;
  const [mySlotIds, setMySlotIds] = useState<Set<string>>(new Set());

  const [turf, setTurf] = useState<TurfDetails | null>(null);
  const [turfLoading, setTurfLoading] = useState(true);
  const [turfError, setTurfError] = useState<string | null>(null);
  const rain = useRain(turf); // outdoor turfs: chance of rain per hour

  const [days] = useState(() => nextDays(14)); // the whole 14-day booking window (036)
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

  // This turf's upcoming tournaments (live spot counts).
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  useEffect(() => {
    fetchTournaments({ turfId: id })
      .then(setTournaments)
      .catch(() => setTournaments([]));
  }, [id]);
  useLiveTournaments(`turf_id=eq.${id}`, (u) => setTournaments((list) => list.map((t) => (t.id === u.id ? { ...t, ...u } : t))));

  // The owner's updates (newest first).
  const [posts, setPosts] = useState<TurfPost[]>([]);
  const [allPosts, setAllPosts] = useState(false); // "Show all" pressed
  useEffect(() => {
    fetchTurfPosts(id)
      .then(setPosts)
      .catch(() => setPosts([]));
  }, [id]);

  // Days the owner closed completely: their date chip says "Closed".
  const [closedDays, setClosedDays] = useState<Set<string>>(new Set());
  useEffect(() => {
    fetchClosedDays(id, days[0].startIso, days[days.length - 1].endIso)
      .then(setClosedDays)
      .catch(() => setClosedDays(new Set()));
  }, [id, days]);
  const shownDays = days.map((d) => (closedDays.has(d.key) ? { ...d, dateText: "Closed" } : d));

  // Live: when anyone books or joins a slot of this turf, update that row in place.
  useLiveSlots(`turf_id=eq.${id}`, (updated) => {
    setSlots((list) => list.map((s) => (s.id === updated.id ? { ...s, ...updated } : s)));
  });

  // Coming back to this screen (e.g. after booking) also re-loads the slots
  // quietly, in case anything changed while the subscription was closed.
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
      .then(async (rows) => {
        // Logged in: also find which of these slots I'm in ("You're in" badge).
        const mine = userId ? await fetchMySlotIds(rows.map((r) => r.id)) : new Set<string>();
        if (!ignore) {
          setSlots(rows);
          setMySlotIds(mine);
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
  }, [id, selectedDay, refreshCount, userId]);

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

  // Same gender rule as the database; also hides a slot the moment a live
  // update makes it men-only / women-only for someone who can't join.
  const visibleSlots = slots.filter((s) => canSeeSlot(s, profile?.gender, userId));
  const size = `${Number(turf.length_m)} x ${Number(turf.width_m)} m`;
  const area = `${Math.round(Number(turf.area_sqm))} m²`;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: turf.name }} />

      <Appear index={0}>
        <TurfPhotos paths={turf.photo_paths} sport={turf.sports[0]} />
      </Appear>

      {/* Name, address, tags */}
      <Appear index={1} style={styles.section}>
        <View style={styles.nameRow}>
          <Text style={[styles.name, styles.flex1]}>{turf.name}</Text>
          <TurfFollowButton turfId={turf.id} />
        </View>
        <View style={styles.inline}>
          <MaterialCommunityIcons name="map-marker" size={16} color={colors.textMuted} />
          <Text style={styles.address}>{turf.address}</Text>
        </View>
        {/* The licence photo matched the turf's details (AI document check). */}
        {turf.doc_check_status === "verified" ? <DocsCheckedBadge /> : null}
        {/* The owner's public page (demo turfs have no owner). */}
        {turf.owner_id ? (
          <View style={styles.ownerRow}>
            <OwnerLink ownerId={turf.owner_id} />
            {/* Chat with or call the owner in the app (no phone numbers shown either way). */}
            {turf.owner_id !== userId ? (
              <>
                <MessageButton to={{ turfId: turf.id }} compact />
                <CallOwnerButton turfId={turf.id} />
              </>
            ) : null}
          </View>
        ) : null}
        <View style={styles.tagRow}>
          {/* 063: each sport with its own limit and price */}
          {turf.sports.map((sport) => {
            const rule = ruleFor(turf, sport);
            return (
              <View key={sport} style={styles.tag}>
                <MaterialCommunityIcons name={SPORT_ICONS[sport]} size={16} color={colors.accent} />
                <Text style={styles.tagText}>
                  {SPORT_LABELS[sport]} · up to {rule.max_players} · {formatRupees(rule.price_per_person)}
                </Text>
              </View>
            );
          })}
          <View style={styles.tag}>
            <MaterialCommunityIcons name={turf.is_outdoor ? "weather-sunny" : "home-roof"} size={16} color={colors.textMuted} />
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
        {/* The two ways to book, side by side. */}
        {turf.sports.length > 1 ? (
          <Stat
            value={formatRupees(Math.min(...turf.sports.map((s) => ruleFor(turf, s).price_per_person)))}
            label="per person · from (see each sport)"
            highlight
          />
        ) : (
          <Stat
            value={formatRupees(ruleFor(turf, turf.sports[0]).price_per_person)}
            label={`per person · up to ${ruleFor(turf, turf.sports[0]).max_players}`}
            highlight
          />
        )}
        <Stat value={formatRupees(turf.price_per_hour)} label="per hour · whole turf" />
      </Appear>

      {/* Where it is: a small fixed map + Navigate (hands off to Google/Apple Maps). */}
      <Appear index={3} style={styles.section}>
        <View style={styles.mapPreview}>
          <TurfMap
            center={{ lat: turf.lat, lng: turf.lng }}
            zoom="close"
            markers={[{ id: turf.id, lat: turf.lat, lng: turf.lng, title: turf.name }]}
            selectedId={turf.id}
            interactive={false}
          />
        </View>
        <PressableScale style={styles.navigateButton} onPress={() => openDirections(turf.lat, turf.lng)}>
          <MaterialCommunityIcons name="navigation-variant" size={20} color={colors.onAccent} />
          <Text style={styles.navigateText}>Navigate</Text>
        </PressableScale>
      </Appear>

      {/* Dates and slots */}
      <Appear index={4} style={styles.section}>
        <View style={styles.headingRow}>
          <Text style={styles.heading}>Pick a date</Text>
          <LiveDot />
        </View>
        <DateChips days={shownDays} selectedKey={selectedDay.key} onSelect={chooseDay} />
      </Appear>

      <View style={styles.slotList}>
        {slotsLoading ? (
          <ActivityIndicator color={colors.accent} style={styles.slotsSpinner} />
        ) : slotsError ? (
          <Text style={styles.errorText}>{`Couldn't load slots: ${slotsError}`}</Text>
        ) : visibleSlots.length === 0 ? (
          <Text style={styles.muted}>No more slots on this day.</Text>
        ) : (
          // New day = new slot ids = new rows, so the stagger replays on every date change.
          visibleSlots.map((slot, index) => (
            <Appear key={slot.id} index={index}>
              <SlotRow slot={slot} turf={turf} isMine={mySlotIds.has(slot.id)} rain={rainAt(rain, slot.starts_at)} />
            </Appear>
          ))
        )}
      </View>

      {/* Ratings, "Players who played here" photos and the latest reviews. */}
      <Appear index={5}>
        <TurfReviews turfId={turf.id} ratingSum={turf.rating_sum} ratingCount={turf.rating_count} />
      </Appear>

      {/* Posts people tagged with this turf. */}
      <Appear index={5} style={styles.section}>
        <TurfTaggedPosts turfId={turf.id} turfName={turf.name} />
      </Appear>

      {/* The owner's updates: latest 2, "Show all" for the rest. */}
      {posts.length > 0 ? (
        <Appear index={5} style={styles.section}>
          <Text style={styles.heading}>Updates</Text>
          <TurfUpdates posts={allPosts ? posts : posts.slice(0, 2)} turfName={turf.name} />
          {posts.length > 2 ? (
            <PressableScale onPress={() => setAllPosts((v) => !v)} style={styles.showAll}>
              <Text style={styles.showAllText}>{allPosts ? "Show fewer" : `Show all ${posts.length} updates`}</Text>
            </PressableScale>
          ) : null}
        </Appear>
      ) : null}

      {/* This turf's upcoming tournaments. */}
      {tournaments.length > 0 ? (
        <Appear index={5} style={styles.section}>
          <Text style={styles.heading}>Tournaments here</Text>
          {tournaments.map((t) => (
            <TournamentCard key={t.id} tournament={t} />
          ))}
        </Appear>
      ) : null}

      <ReportTurf turfId={turf.id} />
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
  ownerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing.sm,
  },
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
  showAll: {
    alignItems: "center",
    paddingVertical: spacing.sm,
  },
  showAllText: {
    color: colors.accent,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  flex1: {
    flex: 1,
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
  mapPreview: {
    height: 170,
    borderRadius: radius.lg,
    overflow: "hidden",
    borderColor: colors.border,
    borderWidth: 1,
  },
  navigateButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: spacing.md,
  },
  navigateText: {
    color: colors.onAccent,
    fontSize: fontSize.lg,
    fontWeight: "900",
  },
  headingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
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
