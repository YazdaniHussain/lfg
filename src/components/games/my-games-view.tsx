import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";

import { Appear } from "@/components/appear";
import { EmptyState } from "@/components/empty-state";
import { PrimaryButton } from "@/components/form/primary-button";
import { SegmentedControl } from "@/components/form/segmented-control";
import { GameCard } from "@/components/games/game-card";
import { HaveACode } from "@/components/games/have-a-code";
import { TournamentGameCard } from "@/components/games/tournament-game-card";
import { limeRefresh } from "@/components/lime-refresh";
import { SkeletonList } from "@/components/skeleton";
import { colors, fontSize, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { fetchMyGames, groupOf, isPayer, type GameGroup, type MyGame } from "@/lib/games";
import { fetchMyReviews, type MyReview } from "@/lib/reviews";
import { fetchMyTournamentEntries, type MyTournamentEntry } from "@/lib/tournaments";

// One row in My games: a booked game, or a tournament you registered for.
type Item =
  | { kind: "game"; id: string; startsAt: string; game: MyGame }
  | { kind: "tournament"; id: string; startsAt: string; entry: MyTournamentEntry };

// Tournament entries: cancelled (by the organiser), past (it ended) or upcoming.
function entryGroup(e: MyTournamentEntry, now: number): GameGroup {
  if (e.status === "cancelled" || !e.tournament || e.tournament.status === "cancelled") return "cancelled";
  return new Date(e.tournament.ends_at).getTime() < now ? "past" : "upcoming";
}

// The "My games" half of the Games tab.
export function MyGamesView({ onTournaments }: { onTournaments: () => void }) {
  const { session } = useAuth();
  const [games, setGames] = useState<MyGame[]>([]);
  const [entries, setEntries] = useState<MyTournamentEntry[]>([]); // tournaments you registered for
  const [reviews, setReviews] = useState<Map<string, MyReview>>(new Map()); // booking id -> your review
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<GameGroup>("upcoming");
  const [loadedAt, setLoadedAt] = useState(0); // when the list was fetched: decides past vs upcoming

  const [refreshing, setRefreshing] = useState(false); // pull to refresh

  // Reload every time the tab comes into view (after booking, cancelling...)
  // and when you pull the list down.
  const load = useCallback(() => {
    if (!session) return;
    Promise.all([fetchMyGames(), fetchMyReviews(), fetchMyTournamentEntries()])
      .then(([rows, mine, myEntries]) => {
        setGames(rows);
        setReviews(mine);
        setEntries(myEntries);
        setLoadedAt(Date.now());
        setError(null);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => {
        setLoading(false);
        setRefreshing(false);
      });
  }, [session]);
  useFocusEffect(load);

  if (!session) {
    return (
      <View style={styles.centre}>
        <MaterialCommunityIcons name="calendar-account-outline" size={56} color={colors.textMuted} />
        <Text style={styles.emptyTitle}>Your games live here</Text>
        <Text style={styles.muted}>Log in to see your bookings and passes.</Text>
        <View style={styles.loginButton}>
          <PrimaryButton title="Log in" onPress={() => router.push("/login")} />
        </View>
      </View>
    );
  }

  // Games (bookings) and tournaments in one list, each in its group.
  const grouped = { upcoming: [] as Item[], past: [] as Item[], cancelled: [] as Item[] };
  for (const g of games) {
    grouped[groupOf(g, loadedAt)].push({ kind: "game", id: g.id, startsAt: g.slot?.starts_at ?? "", game: g });
  }
  for (const e of entries) {
    grouped[entryGroup(e, loadedAt)].push({ kind: "tournament", id: e.id, startsAt: e.tournament?.starts_at ?? "", entry: e });
  }
  // Upcoming: soonest first. Past and cancelled: most recent first.
  const byStart = (a: Item, b: Item) => new Date(a.startsAt || 0).getTime() - new Date(b.startsAt || 0).getTime();
  grouped.upcoming.sort(byStart);
  grouped.past.sort((a, b) => byStart(b, a));
  grouped.cancelled.sort((a, b) => byStart(b, a));

  const list = grouped[tab];

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <HaveACode />
        <SegmentedControl
          options={[
            { value: "upcoming", label: `Upcoming ${grouped.upcoming.length || ""}`.trim() },
            { value: "past", label: "Past" },
            { value: "cancelled", label: "Cancelled" },
          ]}
          value={tab}
          onChange={setTab}
        />
      </View>

      {loading ? (
        <SkeletonList />
      ) : (
        <FlatList
          // key: switching tabs re-mounts the list so the cards stagger in again.
          key={tab}
          data={list}
          keyExtractor={(g) => g.id}
          contentContainerStyle={styles.list}
          ListHeaderComponent={error ? <Text style={styles.error}>{error}</Text> : undefined}
          refreshControl={limeRefresh(refreshing, () => {
            setRefreshing(true);
            load();
          })}
          ListEmptyComponent={<EmptyGames tab={tab} onTournaments={onTournaments} />}
          renderItem={({ item, index }) => (
            <Appear index={index}>
              {item.kind === "tournament" ? (
                <TournamentGameCard entry={item.entry} group={tab} />
              ) : (
                <GameCard
                  game={item.game}
                  group={tab}
                  mine={isPayer(item.game, session.user.id)}
                  ratedStars={reviews.get(item.game.id)?.stars ?? null}
                />
              )}
            </Appear>
          )}
        />
      )}
    </View>
  );
}

// What each tab says when it's empty.
function EmptyGames({ tab, onTournaments }: { tab: GameGroup; onTournaments: () => void }) {
  if (tab === "upcoming") {
    return (
      <EmptyState
        icon="calendar-blank-outline"
        title="No upcoming games"
        text="Book a slot or join an open game, and your pass shows up here."
        action={{ label: "Find a game", onPress: () => router.push("/find") }}
        secondary={{ label: "See tournaments", onPress: onTournaments }}
      />
    );
  }
  if (tab === "past") {
    return <EmptyState icon="history" title="No past games yet" text="Games you've played count towards your stats and streak." />;
  }
  return <EmptyState icon="calendar-remove-outline" title="Nothing cancelled" text="Cancelled bookings and refunds show up here." />;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    padding: spacing.lg,
    paddingBottom: spacing.sm,
    gap: spacing.md,
  },
  list: {
    padding: spacing.lg,
    paddingTop: spacing.sm,
    gap: spacing.md,
  },
  centre: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
    gap: spacing.sm,
  },
  loginButton: {
    alignSelf: "stretch",
    marginTop: spacing.lg,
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
    marginBottom: spacing.sm,
  },
});
