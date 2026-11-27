import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { colors, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { useNotifications } from "@/lib/notifications";

// Header bell with a live unread-count badge.
export function BellButton() {
  const { session } = useAuth();
  const { unreadCount } = useNotifications();
  const label = unreadCount > 99 ? "99+" : String(unreadCount);

  return (
    <Pressable
      onPress={() => router.push(session ? "/notifications" : "/login")}
      hitSlop={10}
      style={styles.button}
      accessibilityLabel={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
    >
      <MaterialCommunityIcons
        name={unreadCount > 0 ? "bell-badge-outline" : "bell-outline"}
        size={24}
        color={unreadCount > 0 ? colors.accent : colors.text}
      />
      {unreadCount > 0 ? (
        // key: a new badge per number, so it fades in fresh when the count changes.
        <Animated.View key={label} entering={FadeIn.duration(200)} style={styles.badge}>
          <Text style={styles.badgeText}>{label}</Text>
        </Animated.View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    paddingHorizontal: spacing.lg,
  },
  badge: {
    position: "absolute",
    top: -6,
    right: spacing.lg - 10,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.accent,
    borderColor: colors.background,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: {
    color: colors.onAccent,
    fontSize: 10,
    fontWeight: "900",
  },
});
