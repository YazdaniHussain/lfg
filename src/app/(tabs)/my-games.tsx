import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from "react-native";

import { Appear } from "@/components/appear";
import { PrimaryButton } from "@/components/form/primary-button";
import { SegmentedControl } from "@/components/form/segmented-control";
import { HaveACode } from "@/components/games/have-a-code";
import { GameCard } from "@/components/games/game-card";
import { colors, fontSize, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { fetchMyGames, groupOf, isPayer, type GameGroup, type MyGame } from "@/lib/games";
import { fetchMyReviews, type MyReview } from "@/lib/reviews";

export default function MyGamesScreen() {
  const { session } = useAuth();
  const [games, setGames] = useState<MyGame[]>([]);
  const [reviews, setReviews] = useState<Map<string, MyReview>>(new Map()); // booking id -> your review
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<GameGroup>("upcoming");
  const [loadedAt, setLoadedAt] = useState(0); // when the list was fetched: decides past vs upcoming

  // Reload every time the tab comes into view (after booking, cancelling...).
  useFocusEffect(
    useCallback(() => {
      if (!session) return;
      Promise.all([fetchMyGames(), fetchMyReviews()])
        .then(([rows, mine]) => {
          setGames(rows);
          setReviews(mine);
          setLoadedAt(Date.now());
          setError(null);
        })
        .catch((e: Error) => setError(e.message))
        .finally(() => setLoading(false));
    }, [session])
  );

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

  const grouped = { upcoming: [] as MyGame[], past: [] as MyGame[], cancelled: [] as MyGame[] };
  for (const g of games) grouped[groupOf(g, loadedAt)].push(g);
  // Upcoming: soonest first. Past and cancelled: most recent first.
  const byStart = (a: MyGame, b: MyGame) =>
    new Date(a.slot?.starts_at ?? 0).getTime() - new Date(b.slot?.starts_at ?? 0).getTime();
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
        <ActivityIndicator style={styles.spinner} size="large" color={colors.accent} />
      ) : (
        <FlatList
          // key: switching tabs re-mounts the list so the cards stagger in again.
          key={tab}
          data={list}
          keyExtractor={(g) => g.id}
          contentContainerStyle={styles.list}
          ListHeaderComponent={error ? <Text style={styles.error}>{error}</Text> : undefined}
          ListEmptyComponent={
            <Appear index={0} style={styles.empty}>
              <MaterialCommunityIcons name="calendar-blank-outline" size={48} color={colors.textMuted} />
              <Text style={styles.muted}>
                {tab === "upcoming" ? "No upcoming games. Find a slot on Home!" : `No ${tab} games.`}
              </Text>
            </Appear>
          }
          renderItem={({ item, index }) => (
            <Appear index={index}>
              <GameCard
                game={item}
                group={tab}
                mine={isPayer(item, session.user.id)}
                ratedStars={reviews.get(item.id)?.stars ?? null}
              />
            </Appear>
          )}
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
    padding: spacing.lg,
    paddingBottom: spacing.sm,
    gap: spacing.md,
  },
  spinner: {
    marginTop: spacing.xxl,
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
    marginBottom: spacing.sm,
  },
});
