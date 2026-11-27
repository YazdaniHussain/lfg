import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";

import { BellButton } from "@/components/bell-button";
import { colors, spacing } from "@/constants/theme";

// Top-right of every tab: (players) a search icon, then the notification bell.
export function HeaderActions({ showSearch }: { showSearch: boolean }) {
  return (
    <View style={styles.row}>
      {showSearch ? (
        <Pressable
          onPress={() => router.push("/search")}
          hitSlop={10}
          style={styles.search}
          accessibilityLabel="Find players"
        >
          <MaterialCommunityIcons name="account-search-outline" size={24} color={colors.text} />
        </Pressable>
      ) : null}
      <BellButton />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
  },
  search: {
    paddingLeft: spacing.lg,
  },
});
