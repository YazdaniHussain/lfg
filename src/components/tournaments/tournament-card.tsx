import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";

import { PressableScale } from "@/components/pressable-scale";
import { SPORT_ICONS, SPORT_LABELS } from "@/constants/sports";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { formatRupees } from "@/lib/pricing";
import { formatDay, formatTimeRange } from "@/lib/time";
import { fillingFast, KIND_COLORS, KIND_LABELS, spotsLeft, type Tournament } from "@/lib/tournaments";
import { mediaUrl } from "@/lib/turfs";

// Small coloured pill: Practice (blue), Friendly (lime), Serious (pink).
export function KindBadge({ kind }: { kind: Tournament["kind"] }) {
  return (
    <View style={[styles.badge, { backgroundColor: KIND_COLORS[kind] }]}>
      <Text style={styles.badgeText}>{KIND_LABELS[kind].toUpperCase()}</Text>
    </View>
  );
}

// The sport, with its icon.
export function SportTag({ sport }: { sport: Tournament["sport"] }) {
  return (
    <View style={styles.sportTag}>
      <MaterialCommunityIcons name={SPORT_ICONS[sport]} size={13} color={colors.textMuted} />
      <Text style={styles.sportText}>{SPORT_LABELS[sport]}</Text>
    </View>
  );
}

// Happening right now (started, not finished).
export function isLive(t: Pick<Tournament, "starts_at" | "ends_at" | "status">): boolean {
  const now = new Date().getTime();
  return t.status !== "cancelled" && new Date(t.starts_at).getTime() <= now && new Date(t.ends_at).getTime() > now;
}

export function LiveBadge() {
  return (
    <View style={styles.liveBadge}>
      <View style={styles.liveDot} />
      <Text style={styles.liveText}>LIVE</Text>
    </View>
  );
}

// The poster, or (no poster) a block in the type's colour with a big trophy.
export function Poster({ tournament, height }: { tournament: Tournament; height: number }) {
  if (tournament.poster_path) {
    return (
      <Image
        source={{ uri: mediaUrl(tournament.poster_path) }}
        style={[styles.poster, { height }]}
        contentFit="cover"
        transition={200}
      />
    );
  }
  const tint = KIND_COLORS[tournament.kind];
  return (
    <View style={[styles.poster, styles.posterFallback, { height, backgroundColor: `${tint}22` }]}>
      <MaterialCommunityIcons name="trophy" size={height * 0.45} color={tint} />
      <MaterialCommunityIcons
        name={SPORT_ICONS[tournament.sport]}
        size={height * 0.22}
        color={tint}
        style={styles.posterSport}
      />
    </View>
  );
}

type Props = {
  tournament: Tournament;
  registered?: boolean; // you have an entry: "You're in"
};

// One tournament on the Tournaments tab or a turf page. A thin bar shows how
// full it is; 75%+ full lights up "Filling fast".
export function TournamentCard({ tournament: t, registered }: Props) {
  const left = spotsLeft(t);
  const hot = fillingFast(t);
  const cancelled = t.status === "cancelled";
  const live = isLive(t);

  return (
    <PressableScale
      style={[styles.card, hot && styles.cardHot, cancelled && styles.cardCancelled]}
      onPress={() => router.push({ pathname: "/tournament/[id]", params: { id: t.id } })}
    >
      <Poster tournament={t} height={130} />
      <View style={styles.body}>
        <View style={styles.badgeRow}>
          <KindBadge kind={t.kind} />
          <SportTag sport={t.sport} />
          {live ? <LiveBadge /> : null}
          {registered ? (
            <View style={styles.inBadge}>
              <MaterialCommunityIcons name="check-circle" size={12} color={colors.onAccent} />
              <Text style={styles.inText}>You&apos;re in</Text>
            </View>
          ) : null}
          {hot ? <Text style={styles.hotText}>🔥 Filling fast</Text> : null}
        </View>

        <Text style={styles.title} numberOfLines={2}>
          {t.title}
        </Text>
        <Text style={styles.when}>
          {formatDay(t.starts_at)} · {formatTimeRange(t.starts_at, t.ends_at)}
        </Text>
        <Text style={styles.muted} numberOfLines={1}>
          {t.turf.name}
        </Text>

        <View style={styles.bottomRow}>
          <Text style={styles.fee}>
            {t.entry_fee === 0 ? "Free" : formatRupees(t.entry_fee)}
            <Text style={styles.muted}> {t.entry_fee === 0 ? "entry" : `per ${t.unit}`}</Text>
          </Text>
          <Text style={[styles.spots, hot && styles.spotsHot, (left === 0 || cancelled) && styles.spotsDone]}>
            {cancelled ? "Cancelled" : left === 0 ? "Full" : `${left} ${t.unit === "team" ? "team" : "player"} ${left === 1 ? "spot" : "spots"} left`}
          </Text>
        </View>
        {!cancelled ? <FillBar share={t.spots_taken / t.total_spots} hot={hot} /> : null}
      </View>
    </PressableScale>
  );
}

// A thin bar that slides to how full the tournament is.
export function FillBar({ share, hot }: { share: number; hot: boolean }) {
  const fill = useSharedValue(0);
  useEffect(() => {
    fill.set(withDelay(150, withTiming(share, { duration: 600, easing: Easing.out(Easing.cubic) })));
  }, [share, fill]);
  const style = useAnimatedStyle(() => ({ width: `${Math.max(2, fill.get() * 100)}%` }));
  return (
    <View style={styles.track}>
      <Animated.View style={[styles.fill, hot && styles.fillHot, style]} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    overflow: "hidden",
  },
  cardHot: {
    borderColor: KIND_COLORS.serious,
  },
  cardCancelled: {
    opacity: 0.55,
  },
  poster: {
    width: "100%",
    backgroundColor: colors.border,
  },
  posterFallback: {
    alignItems: "center",
    justifyContent: "center",
  },
  posterSport: {
    position: "absolute",
    right: spacing.lg,
    bottom: spacing.md,
    opacity: 0.6,
  },
  body: {
    padding: spacing.md,
    gap: spacing.xs,
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing.sm,
  },
  badge: {
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  badgeText: {
    color: colors.onAccent,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1,
  },
  sportTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  sportText: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
  liveBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.danger,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.text,
  },
  liveText: {
    color: colors.text,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1,
  },
  inBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  inText: {
    color: colors.onAccent,
    fontSize: 10,
    fontWeight: "900",
  },
  hotText: {
    color: KIND_COLORS.serious,
    fontSize: fontSize.sm,
    fontWeight: "900",
  },
  title: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "900",
  },
  when: {
    color: colors.accent,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
  muted: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "400",
  },
  bottomRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    marginTop: spacing.xs,
  },
  fee: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "900",
  },
  spots: {
    color: colors.accent,
    fontSize: fontSize.sm,
    fontWeight: "800",
  },
  spotsHot: {
    color: KIND_COLORS.serious,
  },
  spotsDone: {
    color: colors.textMuted,
  },
  track: {
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
    overflow: "hidden",
    marginTop: spacing.xs,
  },
  fill: {
    height: "100%",
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
  },
  fillHot: {
    backgroundColor: KIND_COLORS.serious,
  },
});
