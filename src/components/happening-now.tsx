import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { FlatList, StyleSheet, Text, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { PressableScale } from "@/components/pressable-scale";
import { SPORT_ICONS } from "@/constants/sports";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { formatRupees } from "@/lib/pricing";
import { canSeeSlot, type GenderRule } from "@/lib/slots";
import { supabase } from "@/lib/supabase";
import { formatShortStart } from "@/lib/time";
import { fetchTournaments, spotsLeft } from "@/lib/tournaments";
import type { Sport } from "@/lib/turfs";

type Card =
  | { kind: "game"; id: string; slotId: string; turf: string; sport: Sport; startsAt: string; left: number; price: number; mode: string }
  | { kind: "tournament"; id: string; title: string; turf: string; sport: Sport; startsAt: string; left: number; fee: number; unit: string };

type OpenSlotRow = {
  id: string;
  starts_at: string;
  booked_count: number;
  capacity: number | null;
  join_price: number | null;
  mode: string | null;
  gender_rule: GenderRule;
  host_id: string | null;
  turf: { name: string; sports: Sport[]; status: string };
};

const AUTO_MS = 4500;

// "Happening now" on Home: a live slideshow of open games you can still join
// (next 3 days) and tournaments open for registration. Spots update live.
export function HappeningNow() {
  const { profile, session } = useAuth();
  const userId = session?.user.id ?? null;
  const { width } = useWindowDimensions();
  const cardW = Math.min(width, 520) - spacing.lg * 2;
  const [cards, setCards] = useState<Card[]>([]);
  const [index, setIndex] = useState(0);
  const list = useRef<FlatList<Card>>(null);
  const channelId = useId();
  const userTouched = useRef(false);

  const load = useCallback(() => {
    const now = new Date();
    const until = new Date(now.getTime() + 3 * 86400000).toISOString();
    Promise.all([
      supabase
        .from("slots")
        .select("id, starts_at, booked_count, capacity, join_price, mode, gender_rule, host_id, turf:turfs!inner(name, sports, status)")
        .eq("visibility", "open")
        .eq("turfs.status", "active")
        .gt("starts_at", now.toISOString())
        .lt("starts_at", until)
        .order("starts_at")
        .limit(30),
      fetchTournaments().catch(() => []),
    ]).then(([slots, tournaments]) => {
      const games: Card[] = ((slots.data ?? []) as unknown as OpenSlotRow[])
        .filter((s) => (s.capacity ?? 0) > s.booked_count && canSeeSlot(s, profile?.gender, userId))
        .slice(0, 8)
        .map((s) => ({
          kind: "game",
          id: `g-${s.id}`,
          slotId: s.id,
          turf: s.turf.name,
          sport: s.turf.sports[0],
          startsAt: s.starts_at,
          left: (s.capacity ?? 0) - s.booked_count,
          price: s.join_price ?? 0,
          mode: s.mode ?? "individual",
        }));
      const tours: Card[] = tournaments
        .filter((t) => t.status === "open" && new Date(t.starts_at).getTime() > now.getTime())
        .slice(0, 4)
        .map((t) => ({
          kind: "tournament",
          id: `t-${t.id}`,
          title: t.title,
          turf: t.turf.name,
          sport: t.sport,
          startsAt: t.starts_at,
          left: spotsLeft(t),
          fee: t.entry_fee,
          unit: t.unit,
        }));
      // Mix them: game, game, tournament, ...
      const mixed: Card[] = [];
      let gi = 0;
      let ti = 0;
      while (gi < games.length || ti < tours.length) {
        if (gi < games.length) mixed.push(games[gi++]);
        if (gi < games.length) mixed.push(games[gi++]);
        if (ti < tours.length) mixed.push(tours[ti++]);
      }
      setCards(mixed);
    });
  }, [profile?.gender, userId]);

  useEffect(load, [load]);

  // Live: when spots change anywhere (someone joins / books), refresh.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const channel = supabase
      .channel(`happening:${channelId}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "slots" }, () => {
        if (timer) clearTimeout(timer);
        timer = setTimeout(load, 800); // many changes at once -> one reload
      })
      .subscribe();
    return () => {
      if (timer) clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [load, channelId]);

  // Slides on its own every few seconds (stops once you swipe yourself).
  useEffect(() => {
    if (cards.length < 2) return;
    const timer = setInterval(() => {
      if (userTouched.current) return;
      setIndex((i) => {
        const next = (i + 1) % cards.length;
        list.current?.scrollToOffset({ offset: next * (cardW + spacing.sm), animated: true });
        return next;
      });
    }, AUTO_MS);
    return () => clearInterval(timer);
  }, [cards.length, cardW]);

  if (cards.length === 0) return null;

  function onScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    setIndex(Math.round(e.nativeEvent.contentOffset.x / (cardW + spacing.sm)));
  }

  return (
    <Animated.View entering={FadeIn.duration(300)} style={styles.wrap}>
      <View style={styles.head}>
        <View style={styles.liveDot} />
        <Text style={styles.heading}>Happening now</Text>
      </View>
      <FlatList
        ref={list}
        horizontal
        data={cards}
        keyExtractor={(c) => c.id}
        showsHorizontalScrollIndicator={false}
        snapToInterval={cardW + spacing.sm}
        decelerationRate="fast"
        onScrollBeginDrag={() => {
          userTouched.current = true;
        }}
        onMomentumScrollEnd={onScroll}
        contentContainerStyle={styles.row}
        renderItem={({ item }) => (
          <PressableScale
            style={[styles.card, { width: cardW }, item.kind === "tournament" && styles.cardTour]}
            onPress={() =>
              item.kind === "game"
                ? router.push({ pathname: "/join/[slotId]", params: { slotId: item.slotId } })
                : router.push({ pathname: "/tournament/[id]", params: { id: item.id.slice(2) } })
            }
          >
            <View style={styles.icon}>
              <MaterialCommunityIcons name={item.kind === "game" ? SPORT_ICONS[item.sport] : "trophy"} size={26} color={colors.onAccent} />
            </View>
            <View style={styles.flex1}>
              <Text style={styles.kicker}>
                {item.kind === "game"
                  ? `OPEN GAME · ${item.left} ${item.left === 1 ? "SPOT" : "SPOTS"} LEFT`
                  : `TOURNAMENT · ${item.left} ${item.unit === "team" ? "TEAM " : ""}${item.left === 1 ? "SPOT" : "SPOTS"} LEFT`}
              </Text>
              <Text style={styles.title} numberOfLines={1}>
                {item.kind === "game" ? item.turf : item.title}
              </Text>
              <Text style={styles.sub} numberOfLines={1}>
                {formatShortStart(item.startsAt)} ·{" "}
                {item.kind === "game"
                  ? `${item.price === 0 ? "Free" : `${formatRupees(item.price)}/spot`}`
                  : `${item.turf} · ${item.fee === 0 ? "Free entry" : formatRupees(item.fee)}`}
              </Text>
            </View>
            <View style={styles.cta}>
              <Text style={styles.ctaText}>{item.kind === "game" ? "Join" : "View"}</Text>
            </View>
          </PressableScale>
        )}
      />
      <View style={styles.dots}>
        {cards.map((c, i) => (
          <View key={c.id} style={[styles.dot, i === index && styles.dotOn]} />
        ))}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.accent,
  },
  heading: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "900",
  },
  row: {
    gap: spacing.sm,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.accentSurface,
    borderColor: colors.accent,
    borderWidth: 1.5,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  cardTour: {
    backgroundColor: colors.card,
  },
  icon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  flex1: {
    flex: 1,
    gap: 1,
  },
  kicker: {
    color: colors.accent,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "900",
  },
  sub: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  cta: {
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
  },
  ctaText: {
    color: colors.onAccent,
    fontWeight: "900",
    fontSize: fontSize.sm,
  },
  dots: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 5,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.border,
  },
  dotOn: {
    width: 16,
    backgroundColor: colors.accent,
  },
});
