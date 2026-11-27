import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, StyleSheet } from "react-native";

import { colors, spacing } from "@/constants/theme";

// Header bell. The live unread count comes in Step 9.
export function BellButton() {
  return (
    <Pressable
      onPress={() => router.push("/notifications")}
      hitSlop={10}
      style={styles.button}
      accessibilityLabel="Notifications"
    >
      <MaterialCommunityIcons name="bell-outline" size={24} color={colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    paddingHorizontal: spacing.lg,
  },
});
