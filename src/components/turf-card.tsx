import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useRef } from "react";
import { StyleSheet, Text, View, type HostInstance } from "react-native";

import { PressableScale } from "@/components/pressable-scale";
import { useZoomTransition } from "@/components/zoom-transition";
import { SPORT_ICONS } from "@/constants/sports";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { formatKm } from "@/lib/distance";
import type { TurfListItem } from "@/lib/turfs";

type Props = {
  turf: TurfListItem;
  distanceKm: number;
};

export function TurfCard({ turf, distanceKm }: Props) {
  // numeric columns can be 40 or 40.5; Number() drops a trailing ".0"
  const size = `${Number(turf.length_m)} x ${Number(turf.width_m)} m`;
  const { zoomFrom } = useZoomTransition();
  const sportIconRef = useRef<HostInstance>(null); // the first sport icon; the zoom starts from here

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
        <Text style={styles.name} numberOfLines={1}>
          {turf.name}
        </Text>
        <Text style={styles.distance}>{formatKm(distanceKm)}</Text>
      </View>

      <View style={styles.tagRow}>
        {turf.sports.map((sport, index) => (
          // collapsable={false}: Android must keep this View so it can be measured.
          <View key={sport} ref={index === 0 ? sportIconRef : undefined} collapsable={false}>
            <MaterialCommunityIcons name={SPORT_ICONS[sport]} size={20} color={colors.accent} />
          </View>
        ))}
        <View style={styles.tag}>
          <MaterialCommunityIcons
            name={turf.is_outdoor ? "weather-sunny" : "home-roof"}
            size={14}
            color={colors.textMuted}
          />
          <Text style={styles.tagText}>{turf.is_outdoor ? "Outdoor" : "Indoor"}</Text>
        </View>
        <Text style={styles.tagText}>{size}</Text>
      </View>

      <View style={styles.bottomRow}>
        <Text style={styles.price}>
          ₹{turf.price_per_person}
          <Text style={styles.perPerson}> per person</Text>
        </Text>
        <Text style={styles.players}>up to {turf.max_players} players</Text>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  name: {
    flex: 1, // takes the free space so a long name gets "..." instead of pushing distance off
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "800",
  },
  distance: {
    color: colors.accent,
    fontSize: fontSize.md,
    fontWeight: "700",
  },
  tagRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: spacing.md,
  },
  tag: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  tagText: {
    color: colors.textMuted,
    fontSize: fontSize.md,
  },
  bottomRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
  },
  price: {
    color: colors.text,
    fontSize: fontSize.xxl,
    fontWeight: "900",
  },
  perPerson: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    fontWeight: "400",
  },
  players: {
    color: colors.textMuted,
    fontSize: fontSize.md,
  },
});
