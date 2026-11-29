import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";

import { BellButton } from "@/components/bell-button";
import { colors, spacing } from "@/constants/theme";

type Props = {
  showSearch: boolean; // players: the "find players" icon
  onMenu?: () => void; // Profile tab: the ☰ menu button, after the bell
};

// Top-right of every tab: (players) a search icon, the notification bell and,
// on the Profile tab, the ☰ menu. (Chats have their own tab.)
export function HeaderActions({ showSearch, onMenu }: Props) {
  return (
    <View style={styles.row}>
      {showSearch ? (
        <Pressable
          onPress={() => router.push("/search")}
          hitSlop={10}
          style={styles.icon}
          accessibilityLabel="Find players"
        >
          <MaterialCommunityIcons name="account-search-outline" size={24} color={colors.text} />
        </Pressable>
      ) : null}
      <BellButton />
      {onMenu ? (
        <Pressable onPress={onMenu} hitSlop={10} style={styles.menu} accessibilityLabel="Menu">
          <MaterialCommunityIcons name="menu" size={26} color={colors.text} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
  },
  icon: {
    paddingLeft: spacing.lg,
  },
  menu: {
    paddingLeft: spacing.md,
    paddingRight: spacing.lg,
  },
});
