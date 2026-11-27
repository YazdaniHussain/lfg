import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { formatKm } from "@/lib/distance";
import type { TurfListItem } from "@/lib/turfs";

const SPORT_ICONS = { cricket: "cricket", football: "soccer" } as const;

type Props = {
  turf: TurfListItem;
  distanceKm: number;
};

export function TurfCard({ turf, distanceKm }: Props) {
  // numeric columns can be 40 or 40.5; Number() drops a trailing ".0"
  const size = `${Number(turf.length_m)} x ${Number(turf.width_m)} m`;

  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      onPress={() => router.push({ pathname: "/turf/[id]", params: { id: turf.id } })}
    >
      <View style={styles.topRow}>
        <Text style={styles.name} numberOfLines={1}>
          {turf.name}
        </Text>
        <Text style={styles.distance}>{formatKm(distanceKm)}</Text>
      </View>

      <View style={styles.tagRow}>
        {turf.sports.map((sport) => (
          <MaterialCommunityIcons
            key={sport}
            name={SPORT_ICONS[sport]}
            size={20}
            color={colors.accent}
          />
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
    </Pressable>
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
  pressed: {
    opacity: 0.7,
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
