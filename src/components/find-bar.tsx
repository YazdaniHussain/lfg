import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { Appear } from "@/components/appear";
import { PressableScale } from "@/components/pressable-scale";
import { SportChips } from "@/components/sport-chips";
import { SPORTS } from "@/constants/sports";
import { colors, fontSize, radius, spacing } from "@/constants/theme";

// Top of Home: "Find a game" search bar + quick sport chips. Both open the
// Find screen (a chip opens it with that sport already picked).
export function FindBar() {
  return (
    <Appear index={0} style={styles.wrap}>
      <PressableScale style={styles.bar} onPress={() => router.push("/find")}>
        <MaterialCommunityIcons name="magnify" size={22} color={colors.accent} />
        <View style={styles.flex1}>
          <Text style={styles.title}>Find a game</Text>
          <Text style={styles.hint}>Sport · time · how many of you</Text>
        </View>
        <MaterialCommunityIcons name="tune-variant" size={20} color={colors.textMuted} />
      </PressableScale>
      <SportChips slide options={SPORTS} selected={[]} onPress={(s) => s !== "all" && router.push({ pathname: "/find", params: { sport: s } })} />
    </Appear>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.sm,
  },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.card,
    borderColor: colors.accent,
    borderWidth: 1.5,
    borderRadius: radius.pill,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  flex1: {
    flex: 1,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "900",
  },
  hint: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
});
