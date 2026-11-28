import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import type { GameGroup } from "@/lib/games";
import { formatRupees } from "@/lib/pricing";
import { formatDay, formatTimeRange } from "@/lib/time";
import { KIND_COLORS, KIND_LABELS, type MyTournamentEntry } from "@/lib/tournaments";

// A tournament you registered for, in My games. Tap to open the tournament.
export function TournamentGameCard({ entry, group }: { entry: MyTournamentEntry; group: GameGroup }) {
  const t = entry.tournament;
  const faded = group !== "upcoming";
  const tint = t ? KIND_COLORS[t.kind] : colors.textMuted;

  return (
    <PressableScale
      style={[styles.card, faded && styles.faded]}
      onPress={() => t && router.push({ pathname: "/tournament/[id]", params: { id: t.id } })}
      disabled={!t}
    >
      {/* Trophy in the tournament type's colour. */}
      <View style={[styles.icon, { backgroundColor: faded ? colors.border : tint }]}>
        <MaterialCommunityIcons name="trophy" size={22} color={faded ? colors.textMuted : colors.onAccent} />
      </View>
      <View style={styles.textBox}>
        <View style={styles.titleRow}>
          <Text style={styles.name} numberOfLines={1}>
            {t?.title ?? "Tournament no longer listed"}
          </Text>
          <Text style={[styles.tag, { color: tint }]}>{t ? KIND_LABELS[t.kind].toUpperCase() : ""}</Text>
        </View>
        {t ? (
          <Text style={styles.when}>
            {formatDay(t.starts_at)} · {formatTimeRange(t.starts_at, t.ends_at)}
          </Text>
        ) : null}
        <Text style={styles.meta} numberOfLines={1}>
          {entry.team_name ? `Team ${entry.team_name}` : "Solo"} · {t?.turf.name ?? ""} ·{" "}
          {entry.status === "cancelled"
            ? `${formatRupees(entry.amount - (entry.cancel_fee ?? 0))} refunded`
            : entry.amount === 0
              ? "Free"
              : formatRupees(entry.amount)}
        </Text>
      </View>
      <MaterialCommunityIcons name="chevron-right" size={24} color={colors.textMuted} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  faded: {
    opacity: 0.7,
  },
  icon: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  textBox: {
    flex: 1,
    gap: 2,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  name: {
    flexShrink: 1,
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "800",
  },
  tag: {
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1,
  },
  when: {
    color: colors.accent,
    fontSize: fontSize.md,
    fontWeight: "700",
  },
  meta: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
});
