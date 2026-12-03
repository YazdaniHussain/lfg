import { MaterialCommunityIcons } from "@expo/vector-icons";
import { StyleSheet, Text, TextInput, View } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";

import { SPORT_ICONS, SPORT_LABELS } from "@/constants/sports";
import { colors, fontSize, noFocusRing, radius, spacing } from "@/constants/theme";
import { draftFor, draftProblem, MAX_PLAYERS, SPORT_USUAL, type RuleDrafts } from "@/lib/sport-rules";
import type { Sport } from "@/lib/turfs";

// Owners: one row per sport on the turf (063). How many can play at once
// (the owner types it: the size of the turf, their own wish; the usual
// numbers are only a hint) and the price per person for that sport, with a
// live fair-price check against the whole-turf price per hour.
export function SportRulesEditor({
  sports,
  drafts,
  pricePerHour,
  onChange,
}: {
  sports: Sport[];
  drafts: RuleDrafts;
  pricePerHour: number;
  onChange: (next: RuleDrafts) => void;
}) {
  if (!sports.length) return <Text style={styles.hint}>Pick the sports first (step 1).</Text>;
  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Players & price per sport</Text>
      <Text style={styles.hint}>
        You decide how many can play at once (the size of your turf, your wish; up to {MAX_PLAYERS}) and what one player pays.
      </Text>
      {sports.map((sport, i) => {
        const d = draftFor(drafts, sport);
        const problem = d.pp.trim() ? draftProblem(d, pricePerHour) : null;
        const set = (patch: Partial<typeof d>) => onChange({ ...drafts, [sport]: { ...d, ...patch } });
        return (
          <Animated.View key={sport} entering={FadeInDown.delay(i * 60).duration(220)} style={styles.card}>
            <View style={styles.head}>
              <MaterialCommunityIcons name={SPORT_ICONS[sport]} size={20} color={colors.accent} />
              <Text style={styles.sport}>{SPORT_LABELS[sport]}</Text>
              <Text style={styles.usual}>usual {SPORT_USUAL[sport]}</Text>
            </View>
            <View style={styles.row}>
              {/* players at once: the owner's own number */}
              <View style={[styles.box, styles.flex1]}>
                <MaterialCommunityIcons name="account-group-outline" size={18} color={colors.textMuted} />
                <TextInput
                  value={d.max}
                  onChangeText={(t) => set({ max: t.replace(/\D/g, "") })}
                  keyboardType="number-pad"
                  placeholder="players"
                  placeholderTextColor={colors.textMuted}
                  maxLength={2}
                  style={[styles.input, noFocusRing]}
                  accessibilityLabel={`${SPORT_LABELS[sport]} players at once`}
                />
                <Text style={styles.unit}>at once</Text>
              </View>
              <View style={[styles.box, styles.price]}>
                <Text style={styles.rupee}>₹</Text>
                <TextInput
                  value={d.pp}
                  onChangeText={(t) => set({ pp: t.replace(/\D/g, "") })}
                  keyboardType="number-pad"
                  placeholder="per person"
                  placeholderTextColor={colors.textMuted}
                  maxLength={4}
                  style={[styles.input, noFocusRing]}
                  accessibilityLabel={`${SPORT_LABELS[sport]} price per person`}
                />
              </View>
            </View>
            {d.pp.trim() ? (
              <Animated.Text key={problem ?? "ok"} entering={FadeIn.duration(180)} style={problem ? styles.bad : styles.good}>
                {problem ?? `✓ A full game earns ₹${Number(d.max) * Number(d.pp)}${pricePerHour ? ` (whole turf ₹${pricePerHour})` : ""}`}
              </Animated.Text>
            ) : null}
          </Animated.View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.sm,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "900",
  },
  hint: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  card: {
    gap: spacing.sm,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  sport: {
    color: colors.text,
    fontWeight: "900",
    fontSize: fontSize.md,
  },
  usual: {
    flex: 1,
    textAlign: "right",
    color: colors.textMuted,
    fontSize: 11,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  flex1: {
    flex: 1,
  },
  box: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
  },
  price: {
    width: 130,
  },
  unit: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "700",
  },
  rupee: {
    color: colors.textMuted,
    fontWeight: "800",
  },
  input: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "800",
    paddingVertical: spacing.sm,
  },
  good: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: "700",
  },
  bad: {
    color: colors.danger,
    fontSize: 12,
    fontWeight: "700",
  },
});
