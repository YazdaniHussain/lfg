import { useLocalSearchParams } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { RequirePlayer } from "@/components/require-player";
import { colors, fontSize, spacing } from "@/constants/theme";

// Placeholder. Booking as host + pay comes in Step 4.
export default function BookScreen() {
  const { slotId } = useLocalSearchParams<{ slotId: string }>();

  return (
    <RequirePlayer action="book this slot">
      <View style={styles.screen}>
        <Text style={styles.title}>Booking coming in Step 4</Text>
        <Text style={styles.id}>Slot id: {slotId}</Text>
      </View>
    </RequirePlayer>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
    gap: spacing.sm,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "800",
  },
  id: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
});
