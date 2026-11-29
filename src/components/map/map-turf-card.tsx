import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, type Href } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { PressableScale } from "@/components/pressable-scale";
import { useOpenTurf } from "@/components/use-open-turf";
import { SPORT_ICONS } from "@/constants/sports";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { formatKm } from "@/lib/distance";
import type { MapPlan } from "@/lib/map-plans";
import { formatRupees } from "@/lib/pricing";
import { formatShortStart } from "@/lib/time";
import type { TurfListItem } from "@/lib/turfs";

// The small card shown at the bottom of the map when you tap a pin.
// Tapping it opens the turf with the same sport-icon zoom as the grid.
// If you're going there (plan), a second row opens your pass / the tournament.
export function MapTurfCard({
  turf,
  distanceKm,
  plan,
}: {
  turf: TurfListItem;
  distanceKm: number;
  plan?: MapPlan | null;
}) {
  const { iconRef, openTurf } = useOpenTurf(turf);
  const tournament = plan?.kind === "tournament";

  return (
    <View style={styles.card}>
      <PressableScale style={styles.row} onPress={openTurf}>
        <View ref={iconRef} collapsable={false} style={styles.icon}>
          <MaterialCommunityIcons
            name={SPORT_ICONS[turf.sports[0]]}
            size={26}
            color={colors.onAccent}
          />
        </View>
        <View style={styles.textBox}>
          <Text style={styles.name} numberOfLines={1}>
            {turf.name}
          </Text>
          <Text style={styles.meta}>
            {formatKm(distanceKm)} · {formatRupees(turf.price_per_person)}
            /person
          </Text>
        </View>
        <MaterialCommunityIcons
          name="chevron-right"
          size={26}
          color={colors.accent}
        />
      </PressableScale>
      {plan ? (
        <Pressable
          onPress={() => router.push(plan.link as Href)}
          style={({ pressed }) => [
            styles.plan,
            tournament && styles.planTournament,
            pressed && styles.planPressed,
          ]}
        >
          <MaterialCommunityIcons
            name={tournament ? "trophy" : "ticket-confirmation"}
            size={18}
            color={tournament ? colors.accent : colors.onAccent}
          />
          <Text
            style={[styles.planText, tournament && styles.planTextTournament]}
            numberOfLines={1}
          >
            {tournament
              ? `Your tournament: ${plan.title}`
              : "You're booked here"}{" "}
            · {formatShortStart(plan.startsAt)}
          </Text>
          <Text
            style={[styles.planGo, tournament && styles.planTextTournament]}
          >
            {tournament ? "View" : "Pass"}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderColor: colors.accent,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  plan: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  planTournament: {
    backgroundColor: colors.background,
    borderColor: colors.accent,
    borderWidth: 1,
  },
  planPressed: {
    opacity: 0.75,
  },
  planText: {
    flex: 1,
    color: colors.onAccent,
    fontSize: fontSize.sm,
    fontWeight: "800",
  },
  planTextTournament: {
    color: colors.accent,
  },
  planGo: {
    color: colors.onAccent,
    fontSize: fontSize.sm,
    fontWeight: "900",
  },
  icon: {
    width: 48,
    height: 48,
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
  meta: {
    color: colors.textMuted,
    fontSize: fontSize.md,
  },
});
