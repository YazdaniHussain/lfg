import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { Easing, LinearTransition } from "react-native-reanimated";

import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import type { BookingMode } from "@/lib/booking";
import { formatRupees, type TurfPrices } from "@/lib/pricing";

type Props = {
  turf: TurfPrices;
  value: BookingMode | null;
  onChange: (mode: BookingMode) => void;
};

// The two ways to book, side by side. The chosen tile grows (a smooth
// "morph") and the other shrinks, so it's obvious which one you're on.
export function ModeChooser({ turf, value, onChange }: Props) {
  return (
    <View style={styles.row}>
      <Tile
        icon="account"
        title="Book a spot"
        price={`${formatRupees(turf.price_per_person)}`}
        unit="per person"
        text={`Play with others. Up to ${turf.max_players} players.`}
        selected={value === "individual"}
        dimmed={value === "group"}
        onPress={() => onChange("individual")}
      />
      <Tile
        icon="account-group"
        title="Whole turf"
        price={`${formatRupees(turf.price_per_hour)}`}
        unit="per hour"
        text="Your group, any number of players."
        selected={value === "group"}
        dimmed={value === "individual"}
        onPress={() => onChange("group")}
      />
    </View>
  );
}

type TileProps = {
  icon: ComponentProps<typeof MaterialCommunityIcons>["name"];
  title: string;
  price: string;
  unit: string;
  text: string;
  selected: boolean;
  dimmed: boolean;
  onPress: () => void;
};

const MORPH = LinearTransition.duration(260).easing(Easing.out(Easing.cubic));

function Tile({ icon, title, price, unit, text, selected, dimmed, onPress }: TileProps) {
  return (
    // flex changes 1 -> 1.6 when selected; the layout transition animates the resize.
    <Animated.View layout={MORPH} style={[styles.tileBox, selected && styles.tileBoxSelected]}>
      <PressableScale
        onPress={onPress}
        style={[styles.tile, selected && styles.tileSelected, dimmed && styles.tileDimmed]}
      >
        <MaterialCommunityIcons name={icon} size={26} color={selected ? colors.onAccent : colors.accent} />
        <Text style={[styles.title, selected && styles.onAccent]}>{title}</Text>
        <Text style={[styles.price, selected && styles.onAccent]}>
          {price}
          <Text style={[styles.unit, selected && styles.onAccent]}> {unit}</Text>
        </Text>
        <Text style={[styles.text, selected && styles.onAccent]}>{text}</Text>
      </PressableScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  tileBox: {
    flex: 1,
  },
  tileBoxSelected: {
    flex: 1.6,
  },
  tile: {
    flex: 1,
    gap: spacing.xs,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  tileSelected: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  tileDimmed: {
    opacity: 0.6,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "900",
  },
  price: {
    color: colors.accent,
    fontSize: fontSize.xl,
    fontWeight: "900",
  },
  unit: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "500",
  },
  text: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  onAccent: {
    color: colors.onAccent,
  },
});
