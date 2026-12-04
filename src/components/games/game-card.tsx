import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { PressableScale } from "@/components/pressable-scale";
import { Stars } from "@/components/stars";
import { SPORT_ICONS } from "@/constants/sports";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import type { GameGroup, MyGame } from "@/lib/games";
import { formatRupees } from "@/lib/pricing";
import { formatDay, formatTimeRange } from "@/lib/time";
import { GameRain } from "@/components/rain-chip";

type Props = {
  game: MyGame;
  group: GameGroup;
  mine: boolean; // you paid (false = you joined with the code)
  ratedStars?: number | null; // past games: your stars, or null if not rated yet
};

// One row in My games. Tapping it opens the booking pass.
export function GameCard({ game, group, mine, ratedStars }: Props) {
  const slot = game.slot;
  const faded = group !== "upcoming";

  return (
    <PressableScale
      style={[styles.card, faded && styles.faded]}
      onPress={() => router.push({ pathname: "/pass/[bookingId]", params: { bookingId: game.id } })}
    >
      <View style={styles.icon}>
        <MaterialCommunityIcons
          name={slot ? SPORT_ICONS[slot.turf.sports[0]] : "help"}
          size={24}
          color={faded ? colors.textMuted : colors.onAccent}
        />
      </View>
      <View style={styles.textBox}>
        <Text style={styles.name} numberOfLines={1}>
          {slot?.turf.name ?? "Turf no longer listed"}
        </Text>
        {slot ? (
          <Text style={styles.when}>
            {formatDay(slot.starts_at)} · {formatTimeRange(slot.starts_at, slot.ends_at)}
          </Text>
        ) : null}
        {/* upcoming outdoor games: the chance of rain at that hour */}
        {slot && group === "upcoming" ? <GameRain turf={slot.turf} startsAt={slot.starts_at} /> : null}
        <Text style={styles.meta}>
          {game.code} · {game.spots} {game.spots === 1 ? "player" : "players"}
          {mine
            ? ` · ${game.status === "cancelled" ? `${formatRupees(game.amount - (game.cancel_fee ?? 0))} refunded` : game.amount === 0 ? "Free" : formatRupees(game.amount)}`
            : ""}
        </Text>
        {/* A friend paid; you added yourself with the code. */}
        {!mine ? <Text style={styles.friendTag}>Joined with code</Text> : null}
        {/* Past games: your rating, or a small "Rate this turf" button (optional). */}
        {group === "past" && slot ? (
          ratedStars ? (
            <View style={styles.rated}>
              <Stars value={ratedStars} size={13} />
              <Text style={styles.meta}>You rated</Text>
            </View>
          ) : (
            <PressableScale
              style={styles.rateChip}
              onPress={() => router.push({ pathname: "/review/[bookingId]", params: { bookingId: game.id } })}
            >
              <MaterialCommunityIcons name="star-outline" size={14} color={colors.onAccent} />
              <Text style={styles.rateText}>Rate this turf</Text>
            </PressableScale>
          )
        ) : null}
      </View>
      <MaterialCommunityIcons name="chevron-right" size={24} color={colors.textMuted} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  faded: {
    opacity: 0.7,
  },
  icon: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  textBox: {
    flex: 1,
    gap: 2,
  },
  name: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "800",
  },
  when: {
    color: colors.accent,
    fontSize: fontSize.md,
    fontWeight: "700",
  },
  meta: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  rated: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    marginTop: 2,
  },
  rateChip: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: 4,
    paddingHorizontal: spacing.md,
    marginTop: spacing.xs,
  },
  rateText: {
    color: colors.onAccent,
    fontSize: fontSize.sm,
    fontWeight: "900",
  },
  friendTag: {
    alignSelf: "flex-start",
    color: colors.accent,
    fontSize: fontSize.sm,
    fontWeight: "800",
  },
});
