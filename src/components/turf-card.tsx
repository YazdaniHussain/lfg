import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useRef } from "react";
import { StyleSheet, Text, View, type HostInstance } from "react-native";

import { PressableScale } from "@/components/pressable-scale";
import { useZoomTransition } from "@/components/zoom-transition";
import { SPORT_ICONS } from "@/constants/sports";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { formatKm } from "@/lib/distance";
import { formatRupees } from "@/lib/pricing";
import type { TurfListItem } from "@/lib/turfs";

type Props = {
  turf: TurfListItem;
  distanceKm: number;
};

// Compact tile for the 2-column grid on Home: just what you need to decide
// at a glance. Everything else is on the turf page.
export function TurfCard({ turf, distanceKm }: Props) {
  const { zoomFrom } = useZoomTransition();
  const sportIconRef = useRef<HostInstance>(null); // the zoom starts from this icon

  function openTurf() {
    const navigate = () => router.push({ pathname: "/turf/[id]", params: { id: turf.id } });
    const iconView = sportIconRef.current;
    if (!iconView) {
      navigate();
      return;
    }
    // Find where the icon is on screen right now, then grow it from there.
    iconView.measureInWindow((x, y, width, height) => {
      zoomFrom(
        { x: x + width / 2, y: y + height / 2, size: width, icon: SPORT_ICONS[turf.sports[0]] },
        navigate
      );
    });
  }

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
