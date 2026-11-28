import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from "react-native";

import { Appear } from "@/components/appear";
import { SportChips } from "@/components/sport-chips";
import { TournamentCard } from "@/components/tournaments/tournament-card";
import { SPORT_LABELS, SPORTS } from "@/constants/sports";
import { colors, fontSize, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { fetchMyEntries, fetchTournaments, useLiveTournaments, type Tournament } from "@/lib/tournaments";
import type { Sport } from "@/lib/turfs";

type Filter = Sport | "all";

// Player tab: upcoming tournaments, soonest first. Spots left update live;
// nearly full ones say "Filling fast".
export default function TournamentsScreen() {
  const { session } = useAuth();
  const [items, setItems] = useState<Tournament[] | null>(null);
  const [mine, setMine] = useState<Set<string>>(new Set()); // tournaments you're registered for
  const [filter, setFilter] = useState<Filter>("all");
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Load (on every visit to the tab, and on pull-to-refresh).
  const load = useCallback(() => {
    Promise.all([fetchTournaments(), session ? fetchMyEntries() : Promise.resolve(new Map<string, unknown>())])
      .then(([list, entries]) => {
        setItems(list);
        setMine(new Set(entries.keys()));
        setError(null);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setRefreshing(false));
  }, [session]);
  useFocusEffect(load);

  // Someone registers anywhere: update that card's spots straight away.
  useLiveTournaments(null, (u) => setItems((list) => list?.map((t) => (t.id === u.id ? { ...t, ...u } : t)) ?? null));

  if (!items) {
    return (
      <View style={styles.centre}>
        {error ? <Text style={styles.error}>{error}</Text> : <ActivityIndicator size="large" color={colors.accent} />}
      </View>
    );
  }

  const shown = items.filter((t) => filter === "all" || t.sport === filter);
  // Sports that have tournaments first, then the rest.
  const sportsInOrder = [
    ...SPORTS.filter((s) => items.some((t) => t.sport === s)),
    ...SPORTS.filter((s) => !items.some((t) => t.sport === s)),
  ];

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        {/* Slide through the sports; sports with tournaments come first. */}
        <SportChips slide options={["all", ...sportsInOrder]} selected={[filter]} onPress={setFilter} />
      </View>
      <FlatList
        key={filter} // a new filter re-mounts the list so the cards stagger in again
        data={shown}
        keyExtractor={(t) => t.id}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.accent}
            colors={[colors.accent]}
            onRefresh={() => {
              setRefreshing(true);
              load();
            }}
          />
        }
        ListEmptyComponent={
          <Appear index={0} style={styles.empty}>
            <MaterialCommunityIcons name="trophy-outline" size={52} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>
              {filter === "all" ? "No tournaments yet" : `No ${SPORT_LABELS[filter].toLowerCase()} tournaments right now`}
            </Text>
            <Text style={styles.muted}>When a turf near you announces one, it shows up here.</Text>
          </Appear>
        }
        renderItem={({ item, index }) => (
          <Appear index={index}>
            <TournamentCard tournament={item} registered={mine.has(item.id)} />
          </Appear>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    padding: spacing.lg,
    paddingBottom: spacing.sm,
  },
  list: {
    padding: spacing.lg,
    paddingTop: spacing.sm,
    gap: spacing.lg,
  },
  centre: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
  },
  empty: {
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xxl,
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
  error: {
    color: colors.danger,
    fontSize: fontSize.md,
  },
});
