import { MaterialCommunityIcons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";

import { PressableScale } from "@/components/pressable-scale";
import { useOpenTurf } from "@/components/use-open-turf";
import { SPORT_ICONS } from "@/constants/sports";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { formatKm } from "@/lib/distance";
import { formatRupees } from "@/lib/pricing";
import type { TurfListItem } from "@/lib/turfs";

// The small card shown at the bottom of the map when you tap a pin.
// Tapping it opens the turf with the same sport-icon zoom as the grid.
export function MapTurfCard({ turf, distanceKm }: { turf: TurfListItem; distanceKm: number }) {
  const { iconRef, openTurf } = useOpenTurf(turf);

  return (
    <PressableScale style={styles.card} onPress={openTurf}>
      <View ref={iconRef} collapsable={false} style={styles.icon}>
        <MaterialCommunityIcons name={SPORT_ICONS[turf.sports[0]]} size={26} color={colors.onAccent} />
      </View>
      <View style={styles.textBox}>
        <Text style={styles.name} numberOfLines={1}>
          {turf.name}
        </Text>
        <Text style={styles.meta}>
          {formatKm(distanceKm)} · {formatRupees(turf.price_per_person)}/person
        </Text>
      </View>
      <MaterialCommunityIcons name="chevron-right" size={26} color={colors.accent} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.card,
    borderColor: colors.accent,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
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
