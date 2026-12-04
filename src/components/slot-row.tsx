import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { StyleSheet, Text, View, type TextStyle } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { PressableScale } from "@/components/pressable-scale";
import { RainChip } from "@/components/rain-chip";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { formatJoinPrice, formatRupees, playersNeeded, type TurfPrices } from "@/lib/pricing";
import { GENDER_RULE_LABELS, slotStatus, type Slot } from "@/lib/slots";
import { ruleFor, withSport, type SportRule } from "@/lib/sport-rules";
import type { Sport } from "@/lib/turfs";
import { SPORT_ICONS } from "@/constants/sports";
import { formatTimeRange } from "@/lib/time";

type Props = {
  slot: Slot;
  turf: TurfPrices & { sports?: Sport[]; turf_sports?: SportRule[] | null }; // prices on an Available slot; each sport's rules
  isMine: boolean; // I'm in this game (booked or joined)
  rain?: number | null; // chance of rain in this hour (outdoor turfs)
};

export function SlotRow({ slot, turf, isMine, rain }: Props) {
  const status = slotStatus(slot);
  const time = formatTimeRange(slot.starts_at, slot.ends_at);

  // Private or full games are closed to others, but you can still open your own.
  const closed = status.kind === "private" || status.kind === "full" || status.kind === "closed";
  // 063: a booked hour uses its sport's limit and price
  const needed = playersNeeded(slot.sport ? withSport(turf, slot.sport) : turf);
  const sports = turf.sports ?? [];
  const manySports = sports.length > 1;
  const lowest = manySports ? Math.min(...sports.map((s) => ruleFor(turf, s).price_per_person)) : turf.price_per_person;
  const tappable = isMine || !closed;

  function handlePress() {
    if (status.kind === "tournament") {
      router.push({ pathname: "/tournament/[id]", params: { id: status.tournamentId } });
    } else if (status.kind === "available") {
      router.push({ pathname: "/book/[slotId]", params: { slotId: slot.id } });
    } else {
      router.push({ pathname: "/join/[slotId]", params: { slotId: slot.id } });
    }
  }

  // Right side: a main line and a small line under it.
  let main: string;
  let sub: string;
  let mainStyle: TextStyle = styles.mainOpen;
  switch (status.kind) {
    case "tournament":
      main = "Tournament";
      sub = "Reserved · tap to see it";
      break;
    case "closed":
      main = "Closed";
      sub = "The turf is closed at this time";
      mainStyle = styles.mainClosed;
      break;
    case "available":
      main = "Available";
      sub = `${manySports ? "from " : ""}${formatRupees(lowest)}/person · ${formatRupees(turf.price_per_hour)}/hr`;
      break;
    case "individual":
      main = `${status.spotsLeft} of ${status.capacity} spots left`;
      // Under the players needed: "3/8 to confirm"; at or above it: "Game on".
      sub = `${slot.booked_count >= needed ? "Game on ✓" : `${slot.booked_count}/${needed} to confirm`} · ${formatRupees(status.price)} each · ${GENDER_RULE_LABELS[slot.gender_rule]}`;
      break;
    case "groupOpen":
      main = `Group · ${status.spotsLeft} ${status.spotsLeft === 1 ? "spot" : "spots"} left`;
      sub = `${formatJoinPrice(status.joinPrice)} · ${GENDER_RULE_LABELS[slot.gender_rule]}`;
      break;
    case "private":
      main = status.mode === "group" ? "Group · Private" : "Private game";
      sub = `${status.playing} playing`;
      mainStyle = styles.mainClosed;
      break;
    case "full":
      main = "Full";
      sub = `${status.playing} playing`;
      mainStyle = styles.mainClosed;
      break;
  }

  return (
    <PressableScale
      onPress={handlePress}
      disabled={!tappable}
      style={[styles.row, isMine && styles.rowMine, !tappable && styles.rowClosed]}
    >
      <View style={styles.left}>
        <Text style={styles.time}>{time}</Text>
        <RainChip chance={rain ?? null} />
        {isMine ? (
          <View style={styles.mineBadge}>
            <MaterialCommunityIcons name="check-circle" size={14} color={colors.onAccent} />
            <Text style={styles.mineText}>You&apos;re in</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.right}>
        {status.kind === "available" ? (
          <View style={styles.availableBadge}>
            <Text style={styles.availableText}>{main}</Text>
          </View>
        ) : (
          <View style={styles.mainRow}>
            {/* which sport this hour is (turfs with more than one) */}
            {manySports && slot.sport && slot.mode ? (
              <MaterialCommunityIcons name={SPORT_ICONS[slot.sport]} size={14} color={colors.accent} />
            ) : null}
            {closed ? (
              <MaterialCommunityIcons
                name={status.kind === "private" ? "lock" : status.kind === "closed" ? "store-remove-outline" : "account-group"}
                size={14}
                color={colors.textMuted}
              />
            ) : null}
            {/* key: when a live update changes the text, it fades in fresh. */}
            <Animated.Text key={main} entering={FadeIn.duration(220)} style={mainStyle}>
              {main}
            </Animated.Text>
          </View>
        )}
        <Animated.Text key={sub} entering={FadeIn.duration(220)} style={styles.sub}>
          {sub}
        </Animated.Text>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  rowMine: {
    borderColor: colors.accent,
    borderWidth: 1.5,
  },
  rowClosed: {
    opacity: 0.5,
  },
  left: {
    gap: spacing.xs,
    alignItems: "flex-start",
  },
  time: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "700",
  },
  mineBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: 2,
    paddingHorizontal: spacing.sm,
  },
  mineText: {
    color: colors.onAccent,
    fontSize: fontSize.sm,
    fontWeight: "800",
  },
  right: {
    flexShrink: 1,
    alignItems: "flex-end",
    gap: 2,
  },
  availableBadge: {
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  availableText: {
    color: colors.onAccent,
    fontSize: fontSize.sm,
    fontWeight: "800",
  },
  mainRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  mainOpen: {
    color: colors.accent,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  mainClosed: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "700",
  },
  sub: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    textAlign: "right",
  },
});
