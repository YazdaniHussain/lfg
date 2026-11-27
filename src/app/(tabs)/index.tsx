import { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, FadeIn, FadeOut, SlideInDown } from "react-native-reanimated";

import { Appear } from "@/components/appear";
import { SegmentedControl } from "@/components/form/segmented-control";
import { MapTurfCard } from "@/components/map/map-turf-card";
import { TurfMap } from "@/components/map/turf-map";
import { TurfCard } from "@/components/turf-card";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { supabase } from "@/lib/supabase";
import { fetchNearbyTurfs, type TurfWithDistance } from "@/lib/turfs";

export default function Home() {
  const [turfs, setTurfs] = useState<TurfWithDistance[]>([]);
  const [usingFallback, setUsingFallback] = useState(false);
  const [origin, setOrigin] = useState<{ lat: number; lng: number } | null>(null); // me (or Anantapur)
  const [view, setView] = useState<"list" | "map">("list");
  const [selectedId, setSelectedId] = useState<string | null>(null); // pin tapped on the map
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // TEMPORARY Supabase connection check. Remove in Step 11.
  const [supabaseStatus, setSupabaseStatus] = useState("Checking Supabase...");

  // Bumping this number re-runs the loading effect below ("Try again" button).
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    fetchNearbyTurfs()
      .then(({ items, usingFallback, origin }) => {
        setTurfs(items);
        setUsingFallback(usingFallback);
        setOrigin(origin);
        setError(null);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [reloadCount]);

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ error }) =>
        setSupabaseStatus(error ? `Supabase error: ${error.message}` : "Supabase connected ✓")
      )
      .catch((err: Error) => setSupabaseStatus(`Supabase error: ${err.message}`));
  }, []);

  function retry() {
    setLoading(true);
    setError(null);
    setReloadCount((n) => n + 1);
  }

  const selected = turfs.find((t) => t.turf.id === selectedId) ?? null;

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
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
          <Text style={styles.note}>Showing distances from Anantapur</Text>
        )}
        <Text style={styles.debug}>{supabaseStatus}</Text>
      </View>

      {loading ? (
        <ActivityIndicator style={styles.centre} size="large" color={colors.accent} />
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
            markers={turfs.map(({ turf }) => ({ id: turf.id, lat: turf.lat, lng: turf.lng, title: turf.name }))}
            selectedId={selectedId}
            userLocation={usingFallback ? null : origin}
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
              <MapTurfCard turf={selected.turf} distanceKm={selected.km} />
            </Animated.View>
          ) : (
            <Animated.View entering={FadeIn.duration(200)} style={styles.mapHint} pointerEvents="none">
              <Text style={styles.mapHintText}>Tap a pin to see the turf</Text>
            </Animated.View>
          )}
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
          ListEmptyComponent={<Text style={styles.note}>No turfs yet.</Text>}
        />
      )}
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
    gap: spacing.xs,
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
    color: colors.textMuted,
    fontSize: fontSize.md,
  },
  debug: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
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
