import { StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { LiveDot } from "@/components/live-dot";
import { colors, fontSize, radius, spacing } from "@/constants/theme";

type Props = {
  spotsLeft: number;
  cap: number;
  tags: string[]; // e.g. ["Intermediate", "Everyone"]
};

// Big live counter. When someone joins, the number fades to its new value
// and the fill bar slides, without the user refreshing anything.
export function LiveSpotsLeft({ spotsLeft, cap, tags }: Props) {
  const filled = cap > 0 ? (cap - spotsLeft) / cap : 1;

  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.numberRow}>
          {/* key={spotsLeft}: a new Text per value, so it fades in fresh on every change. */}
          <Animated.Text key={spotsLeft} entering={FadeIn.duration(220)} style={styles.number}>
            {spotsLeft}
          </Animated.Text>
          <Text style={styles.label}>{spotsLeft === 1 ? "spot left" : "spots left"}</Text>
        </View>
        <LiveDot />
      </View>

      <View style={styles.track}>
        <View style={[styles.fill, { width: `${filled * 100}%` }]} />
      </View>
      <Text style={styles.muted}>
        {cap - spotsLeft} of {cap} players in
      </Text>

      <View style={styles.tagRow}>
        {tags.map((tag) => (
          <View key={tag} style={styles.tag}>
            <Text style={styles.tagText}>{tag}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  numberRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: spacing.sm,
  },
  number: {
    color: colors.accent,
    fontSize: 64,
    fontWeight: "900",
    lineHeight: 70,
  },
  label: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "800",
  },
  track: {
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
  },
  muted: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  tagRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  tag: {
    borderColor: colors.accent,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingVertical: 2,
    paddingHorizontal: spacing.md,
  },
  tagText: {
    color: colors.accent,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
});
