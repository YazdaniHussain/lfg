import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, FadeIn, FadeOut, SlideInDown } from "react-native-reanimated";

import { Appear } from "@/components/appear";
import { EmptyState } from "@/components/empty-state";
import { FindBar } from "@/components/find-bar";
import { SegmentedControl } from "@/components/form/segmented-control";
import { limeRefresh } from "@/components/lime-refresh";
import { MapTurfCard } from "@/components/map/map-turf-card";
import { TurfMap } from "@/components/map/turf-map";
import { SkeletonGrid } from "@/components/skeleton";
import { HappeningNow } from "@/components/happening-now";
import { TournamentStrip } from "@/components/tournaments/tournament-strip";
import { TurfCard } from "@/components/turf-card";
import { SPORT_ICONS } from "@/constants/sports";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { distanceKm } from "@/lib/distance";
import { watchUserLocation } from "@/lib/location";
import { fetchMyMapPlans, type MapPlan } from "@/lib/map-plans";
import { formatShortStart } from "@/lib/time";
import { fetchNearbyTurfs, type TurfWithDistance } from "@/lib/turfs";

export default function Home() {
  const [turfs, setTurfs] = useState<TurfWithDistance[]>([]);
  const [usingFallback, setUsingFallback] = useState(false);
  const [origin, setOrigin] = useState<{ lat: number; lng: number } | null>(null); // me (or Anantapur)
  const [view, setView] = useState<"list" | "map">("list");
  const [selectedId, setSelectedId] = useState<string | null>(null); // pin tapped on the map
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const meRef = useRef<{ lat: number; lng: number } | null>(null); // latest live position

  // Bumping this number re-runs the loading effect below ("Try again" button).
  const [reloadCount, setReloadCount] = useState(0);
  const [refreshing, setRefreshing] = useState(false); // pull to refresh
  const { session, profile } = useAuth();
  const isPlayer = session !== null && profile?.role === "player";
  const [plans, setPlans] = useState<Map<string, MapPlan>>(new Map()); // turfs you're going to

  // Your upcoming bookings + tournaments, re-read every time Home comes into
  // view (so a new booking shows on the map as soon as you come back).
  useFocusEffect(
    useCallback(() => {
      if (!isPlayer) return;
      fetchMyMapPlans()
        .then(setPlans)
        .catch(() => setPlans(new Map())); // the map still works without them
    }, [isPlayer])
  );

  // Live location: keeps the blue dot moving. And if the first try failed
  // (e.g. indoors at home, GPS slow), the first real position fixes it:
  // distances are re-measured from you and the note disappears.
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null); // the blue dot
  const fallbackRef = useRef(false);
  useEffect(() => {
    fallbackRef.current = usingFallback;
  }, [usingFallback]);

  // Starts after the first load, which is when the permission was asked.
  useEffect(() => {
    if (loading) return;
    let stop = () => {};
    let cancelled = false;
    watchUserLocation((lat, lng) => {
      setMe({ lat, lng });
      meRef.current = { lat, lng };
      if (!fallbackRef.current) return; // the map keeps its centre while you move
      fallbackRef.current = false;
      setOrigin({ lat, lng });
      setUsingFallback(false);
      setTurfs((list) =>
        list
          .map((item) => ({ ...item, km: distanceKm(lat, lng, item.turf.lat, item.turf.lng) }))
          .sort((a, b) => a.km - b.km)
      );
    }).then((s) => (cancelled ? s() : (stop = s)));
    return () => {
      cancelled = true;
      stop();
    };
  }, [loading]);

  useEffect(() => {
    fetchNearbyTurfs()
      .then(({ items, usingFallback, origin }) => {
        // The live watch may already have found you: use that instead.
        const here = usingFallback ? meRef.current : null;
        if (here) {
          setTurfs(
            items
              .map((item) => ({ ...item, km: distanceKm(here.lat, here.lng, item.turf.lat, item.turf.lng) }))
              .sort((a, b) => a.km - b.km)
          );
          setUsingFallback(false);
          setOrigin(here);
        } else {
          setTurfs(items);
          setUsingFallback(usingFallback);
          setOrigin(origin);
        }
        setError(null);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => {
        setLoading(false);
        setRefreshing(false);
      });
  }, [reloadCount]);

  // Pull down on the grid: re-read turfs (and your plans) without the skeleton.
  function refresh() {
    setRefreshing(true);
    setReloadCount((n) => n + 1);
    if (isPlayer) fetchMyMapPlans().then(setPlans).catch(() => {});
  }

  function retry() {
    setLoading(true);
    setError(null);
    setReloadCount((n) => n + 1);
  }

  const selected = turfs.find((t) => t.turf.id === selectedId) ?? null;
  const myDot = me ?? (usingFallback ? null : origin);

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        {/* Start here: search by sport, time and group size. */}
        <FindBar />
        <View style={styles.titleRow}>
          <Text style={styles.title}>Turfs near you</Text>
          <View style={styles.viewSwitch}>
            <SegmentedControl
              options={[
                { value: "list", label: "List" },
                { value: "map", label: "Map" },
              ]}
              value={view}
              onChange={(v) => {
                setView(v);
                setSelectedId(null);
              }}
            />
          </View>
        </View>
        {usingFallback && !loading && (
          // Tap to ask for the location again (e.g. after turning Location on).
          <Pressable onPress={retry} style={styles.noteRow}>
            <MaterialCommunityIcons name="crosshairs-question" size={16} color={colors.textMuted} />
            <Text style={styles.note}>
              Couldn&apos;t find you, showing distances from Anantapur. <Text style={styles.noteLink}>Retry</Text>
            </Text>
          </Pressable>
        )}
      </View>

      {loading ? (
        <SkeletonGrid />
      ) : error ? (
        <View style={styles.centre}>
          <Text style={styles.errorText}>{`Couldn't load turfs: ${error}`}</Text>
          <Pressable style={styles.retryButton} onPress={retry}>
            <Text style={styles.retryText}>Try again</Text>
          </Pressable>
        </View>
      ) : view === "map" && origin ? (
        // key: switching List/Map cross-fades between the two.
        <Animated.View key="map" entering={FadeIn.duration(250)} style={styles.mapBox}>
          <TurfMap
            center={origin}
            markers={turfs.map(({ turf }) => {
              const plan = plans.get(turf.id);
              return {
                id: turf.id,
                lat: turf.lat,
                lng: turf.lng,
                title: turf.name,
                highlight: plan
                  ? { kind: plan.kind, icon: SPORT_ICONS[plan.sport], label: formatShortStart(plan.startsAt) }
                  : null,
              };
            })}
            selectedId={selectedId}
            userLocation={myDot}
            onMarkerPress={setSelectedId}
            onMapPress={() => setSelectedId(null)}
          />
          {selected ? (
            // key: a different turf slides a fresh card up from the bottom.
            <Animated.View
              key={selected.turf.id}
              entering={SlideInDown.duration(260).easing(Easing.out(Easing.cubic))}
              exiting={FadeOut.duration(150)}
              style={styles.mapCard}
            >
              <MapTurfCard turf={selected.turf} distanceKm={selected.km} plan={plans.get(selected.turf.id)} />
            </Animated.View>
          ) : (
            <Animated.View entering={FadeIn.duration(200)} style={styles.mapHint} pointerEvents="none">
              <Text style={styles.mapHintText}>Tap a pin to see the turf</Text>
            </Animated.View>
          )}
          {/* What the pins mean */}
          <Animated.View entering={FadeIn.delay(150).duration(250)} style={styles.legend} pointerEvents="none">
            <LegendItem icon="circle" label="Turf" />
            {myDot ? <LegendItem icon="circle" label="You" color="#3B82F6" /> : null}
            {plans.size > 0 ? (
              <>
                <LegendItem icon="ticket-confirmation" label="Booked" />
                <LegendItem icon="trophy" label="Tournament" />
              </>
            ) : null}
          </Animated.View>
        </Animated.View>
      ) : (
        <FlatList
          data={turfs}
          keyExtractor={(item) => item.turf.id}
          numColumns={2} // a 2-column grid: 6 turfs fit on one screen
          columnWrapperStyle={styles.gridRow}
          renderItem={({ item, index }) => (
            <Appear index={index} style={styles.gridCell}>
              <TurfCard turf={item.turf} distanceKm={item.km} />
            </Appear>
          )}
          contentContainerStyle={styles.list}
          // The highlighted tournaments strip sits above the turf grid (hidden when there are none).
          ListHeaderComponent={
            <>
              {/* Live: open games with spots left + tournaments open now. */}
              <HappeningNow />
              <TournamentStrip />
            </>
          }
          refreshControl={limeRefresh(refreshing, refresh)}
          ListEmptyComponent={
            <EmptyState icon="soccer-field" title="No turfs yet" text="Turfs near you will show up here. Pull down to refresh." />
          }
        />
      )}
    </View>
  );
}

function LegendItem({ icon, label, color = colors.accent }: { icon: "circle" | "ticket-confirmation" | "trophy"; label: string; color?: string }) {
  return (
    <View style={styles.legendItem}>
      <MaterialCommunityIcons name={icon} size={icon === "circle" ? 10 : 14} color={color} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    gap: spacing.md,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  viewSwitch: {
    width: 140,
  },
  mapBox: {
    flex: 1,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.lg,
    borderRadius: radius.lg,
    overflow: "hidden", // rounded corners on the map
    borderColor: colors.border,
    borderWidth: 1,
  },
  mapCard: {
    position: "absolute",
    left: spacing.md,
    right: spacing.md,
    bottom: spacing.md,
  },
  mapHint: {
    position: "absolute",
    alignSelf: "center",
    bottom: spacing.md,
    backgroundColor: colors.card,
    borderRadius: radius.pill,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  legend: {
    position: "absolute",
    top: spacing.sm,
    left: spacing.sm,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    backgroundColor: colors.card,
    opacity: 0.94,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  legendText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: "700",
  },
  noteRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  noteLink: {
    color: colors.accent,
    fontWeight: "800",
  },
  mapHintText: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  title: {
    flexShrink: 1,
    color: colors.text,
    fontSize: fontSize.xxl,
    fontWeight: "800",
  },
  note: {
    flexShrink: 1,
    color: colors.textMuted,
    fontSize: fontSize.md,
  },
  gridRow: {
    gap: spacing.md,
  },
  gridCell: {
    flex: 1,
    maxWidth: "50%", // a lone last tile stays half width instead of stretching
  },
  list: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  centre: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
    gap: spacing.lg,
  },
  errorText: {
    color: colors.danger,
    fontSize: fontSize.lg,
    textAlign: "center",
  },
  retryButton: {
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
  },
  retryText: {
    color: colors.onAccent,
    fontSize: fontSize.lg,
    fontWeight: "800",
  },
});
