import { StyleSheet, Text, View } from "react-native";

import { colors, fontSize, radius, spacing } from "@/constants/theme";

// "● Active" (lime) or "● Hidden" (red).
export function StatusPill({ status }: { status: "active" | "hidden" }) {
  const active = status === "active";
  return (
    <View style={[styles.pill, active ? styles.active : styles.hidden]}>
      <View style={[styles.dot, { backgroundColor: active ? colors.accent : colors.danger }]} />
      <Text style={[styles.text, { color: active ? colors.accent : colors.danger }]}>
        {active ? "Active" : "Hidden"}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    alignSelf: "flex-start",
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingVertical: 2,
    paddingHorizontal: spacing.sm,
  },
  active: {
    borderColor: colors.accent,
  },
  hidden: {
    borderColor: colors.danger,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  text: {
    fontSize: fontSize.sm,
    fontWeight: "800",
  },
});
