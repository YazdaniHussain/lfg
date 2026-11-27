import { MaterialCommunityIcons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";

import { PressableScale } from "@/components/pressable-scale";
import { Stars } from "@/components/stars";
import { useOpenTurf } from "@/components/use-open-turf";
import { SPORT_ICONS } from "@/constants/sports";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { formatKm } from "@/lib/distance";
import { formatRupees } from "@/lib/pricing";
import { averageRating } from "@/lib/reviews";
import type { TurfListItem } from "@/lib/turfs";

type Props = {
  turf: TurfListItem;
  distanceKm: number;
};

// Compact tile for the 2-column grid on Home: just what you need to decide
// at a glance. Everything else is on the turf page.
export function TurfCard({ turf, distanceKm }: Props) {
  const { iconRef: sportIconRef, openTurf } = useOpenTurf(turf);
  const rating = averageRating(turf.rating_sum, turf.rating_count);

  return (
    <PressableScale style={styles.card} onPress={openTurf}>
      <View style={styles.topRow}>
        {/* collapsable={false}: Android must keep this View so it can be measured. */}
        <View ref={sportIconRef} collapsable={false} style={styles.iconCircle}>
          <MaterialCommunityIcons name={SPORT_ICONS[turf.sports[0]]} size={26} color={colors.onAccent} />
        </View>
        <Text style={styles.distance}>{formatKm(distanceKm)}</Text>
      </View>

      <Text style={styles.name} numberOfLines={2}>
        {turf.name}
      </Text>

      {/* Rating: stars + average + how many ratings, or "New" before anyone rates. */}
      <View style={styles.metaRow}>
        {rating === null ? (
          <Text style={styles.newTag}>New · no ratings yet</Text>
        ) : (
          <>
            <Stars value={rating} size={12} />
            <Text style={styles.ratingText}>
              {rating.toFixed(1)} <Text style={styles.meta}>({turf.rating_count})</Text>
            </Text>
          </>
        )}
      </View>

      <View style={styles.metaRow}>
        <MaterialCommunityIcons
          name={turf.is_outdoor ? "weather-sunny" : "home-roof"}
          size={13}
          color={colors.textMuted}
        />
        <Text style={styles.meta}>{turf.is_outdoor ? "Outdoor" : "Indoor"}</Text>
        {turf.sports.length > 1 ? (
          <MaterialCommunityIcons name={SPORT_ICONS[turf.sports[1]]} size={13} color={colors.textMuted} />
        ) : null}
      </View>

      <View>
        <Text style={styles.price}>
          {formatRupees(turf.price_per_person)}
          <Text style={styles.per}>/person</Text>
        </Text>
        <Text style={styles.per}>{formatRupees(turf.price_per_hour)}/hr whole turf</Text>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1, // half the row width in the grid
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  distance: {
    color: colors.accent,
    fontSize: fontSize.sm,
    fontWeight: "800",
  },
  name: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "800",
    minHeight: 44, // two lines, so tiles in a row line up
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  meta: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  ratingText: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: "800",
  },
  newTag: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  price: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "900",
  },
  per: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "400",
  },
});
