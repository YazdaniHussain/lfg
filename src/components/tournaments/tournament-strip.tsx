import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, FadeInRight } from "react-native-reanimated";

import { PressableScale } from "@/components/pressable-scale";
import { isLive, KindBadge, LiveBadge, Poster, SportTag } from "@/components/tournaments/tournament-card";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { formatRupees } from "@/lib/pricing";
import { formatShortStart } from "@/lib/time";
import { fetchTournaments, fillingFast, KIND_COLORS, spotsLeft, useLiveTournaments, type Tournament } from "@/lib/tournaments";

const CARD_W = 210;

// Home: a highlighted strip of upcoming tournaments, sliding in from the right.
// Hidden when there are none. Spots update live.
export function TournamentStrip() {
  const [items, setItems] = useState<Tournament[]>([]);

  useFocusEffect(
    useCallback(() => {
      fetchTournaments()
        .then((list) => setItems(list.filter((t) => new Date(t.starts_at).getTime() > Date.now()).slice(0, 10)))
        .catch(() => setItems([]));
    }, [])
  );

  useLiveTournaments(null, (u) => setItems((list) => list.map((t) => (t.id === u.id ? { ...t, ...u } : t))));

  if (items.length === 0) return null;

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text style={styles.heading}>🏆 Tournaments</Text>
        <PressableScale onPress={() => router.push({ pathname: "/games", params: { view: "tournaments" } })}>
          <Text style={styles.seeAll}>See all</Text>
        </PressableScale>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {items.map((t, i) => {
          const left = spotsLeft(t);
          const hot = fillingFast(t);
          return (
            <Animated.View
              key={t.id}
              entering={FadeInRight.delay(Math.min(i, 6) * 70)
                .duration(320)
                .easing(Easing.out(Easing.cubic))}
            >
              <PressableScale
                style={[styles.card, hot && styles.cardHot]}
                onPress={() => router.push({ pathname: "/tournament/[id]", params: { id: t.id } })}
              >
                <Poster tournament={t} height={90} />
                <View style={styles.body}>
                  <View style={styles.badges}>
                    <KindBadge kind={t.kind} />
                    {isLive(t) ? <LiveBadge /> : <SportTag sport={t.sport} />}
                  </View>
                  <Text style={styles.title} numberOfLines={1}>
                    {t.title}
                  </Text>
                  <Text style={styles.when} numberOfLines={1}>
                    {formatShortStart(t.starts_at)} · {t.turf.name}
                  </Text>
                  <Text style={[styles.spots, hot && styles.spotsHot]}>
                    {left === 0 ? "Full" : hot ? `🔥 ${left} left` : `${left} spots left`} ·{" "}
                    {t.entry_fee === 0 ? "Free" : formatRupees(t.entry_fee)}
                  </Text>
                </View>
              </PressableScale>
            </Animated.View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.sm,
    marginBottom: spacing.lg, // space above the turf grid
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  heading: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "900",
  },
  seeAll: {
    color: colors.accent,
    fontSize: fontSize.sm,
    fontWeight: "800",
  },
  row: {
    gap: spacing.md,
  },
  card: {
    width: CARD_W,
    backgroundColor: colors.card,
    borderColor: colors.accent,
    borderWidth: 1,
    borderRadius: radius.lg,
    overflow: "hidden",
  },
  cardHot: {
    borderColor: KIND_COLORS.serious,
  },
  body: {
    padding: spacing.sm,
    gap: 3,
    alignItems: "flex-start",
  },
  badges: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "900",
  },
  when: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  spots: {
    color: colors.accent,
    fontSize: fontSize.sm,
    fontWeight: "800",
  },
  spotsHot: {
    color: KIND_COLORS.serious,
  },
});
