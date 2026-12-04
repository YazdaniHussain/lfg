import { MaterialCommunityIcons } from "@expo/vector-icons";
import { StyleSheet, Text } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { colors, fontSize, radius } from "@/constants/theme";
import { rainAt, showRain, useRain } from "@/lib/weather";

// "🌧 70%": the chance of rain at that hour (outdoor turfs). Nothing under 30%.
// long = "70% chance of rain" (passes), short = "70%" (slot rows).
export function RainChip({ chance, long }: { chance: number | null; long?: boolean }) {
  if (!showRain(chance)) return null;
  const heavy = chance >= 60;
  return (
    <Animated.View entering={FadeIn.duration(250)} style={[styles.chip, heavy && styles.heavy]}>
      <MaterialCommunityIcons name={heavy ? "weather-pouring" : "weather-rainy"} size={13} color={heavy ? "#FFFFFF" : "#7CC4FF"} />
      <Text style={[styles.text, heavy && styles.textHeavy]}>{long ? `${chance}% chance of rain` : `${chance}%`}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 3,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: radius.pill,
    backgroundColor: "rgba(61,139,255,0.16)",
    borderWidth: 1,
    borderColor: "rgba(124,196,255,0.45)",
  },
  heavy: {
    backgroundColor: "#2F6FDB",
    borderColor: "#2F6FDB",
  },
  text: {
    color: colors.text,
    fontSize: fontSize.sm - 2,
    fontWeight: "800",
  },
  textHeavy: {
    color: "#FFFFFF",
  },
});

// The chip for one game: fetches the turf's forecast itself (outdoor only).
export function GameRain({
  turf,
  startsAt,
  long,
}: {
  turf: { lat: number; lng: number; is_outdoor?: boolean | null };
  startsAt: string;
  long?: boolean;
}) {
  const rain = useRain({ lat: turf.lat, lng: turf.lng, is_outdoor: turf.is_outdoor === true });
  return <RainChip chance={rainAt(rain, startsAt)} long={long} />;
}
