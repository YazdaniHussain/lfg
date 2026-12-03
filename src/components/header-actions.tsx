import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";

import { BellButton } from "@/components/bell-button";
import { useAuth } from "@/lib/auth";
import { colors, spacing } from "@/constants/theme";

type Props = {
  onMenu?: () => void; // Profile tab: the ☰ menu button, after the bell
};

// Top-right of every tab: find players, (owners) the feed of posts (players
// have a Posts tab), the notification bell and, on the Profile tab, the ☰ menu.
export function HeaderActions({ onMenu }: Props) {
  const isOwner = useAuth().profile?.role === "owner";
  return (
    <View style={styles.row}>
      <Pressable onPress={() => router.push("/search")} hitSlop={10} style={styles.icon} accessibilityLabel="Find players">
        <MaterialCommunityIcons name="account-search-outline" size={24} color={colors.text} />
      </Pressable>
      {isOwner ? (
        <Pressable onPress={() => router.push("/feed")} hitSlop={10} style={styles.icon} accessibilityLabel="Feed">
          <MaterialCommunityIcons name="image-multiple-outline" size={23} color={colors.text} />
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
