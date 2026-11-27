import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, type Href } from "expo-router";
import type { ComponentProps } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, SlideInUp, SlideOutUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { NOTIFICATION_ICONS, type AppNotification } from "@/lib/notification-types";

type Props = {
  notification: AppNotification | null;
  onOpen: (item: AppNotification) => void;
  onDismiss: () => void;
};

type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];

// Slides down from the top when a notification arrives while the app is open,
// then slides away after a few seconds. Tap to open it, x to dismiss.
export function NotificationBanner({ notification, onOpen, onDismiss }: Props) {
  const insets = useSafeAreaInsets();
  if (!notification) return null;

  const icon = (NOTIFICATION_ICONS[notification.kind] ?? "bell-outline") as IconName;

  return (
    <Animated.View
      key={notification.id}
      entering={SlideInUp.duration(300).easing(Easing.out(Easing.cubic))}
      exiting={SlideOutUp.duration(220)}
      style={[styles.wrapper, { top: insets.top + spacing.sm }]}
      pointerEvents="box-none"
    >
      <PressableScale
        style={styles.banner}
        onPress={() => {
          onOpen(notification);
          if (notification.link) router.push(notification.link as Href);
        }}
      >
        <View style={styles.iconCircle}>
          <MaterialCommunityIcons name={icon} size={20} color={colors.onAccent} />
        </View>
        <View style={styles.textBox}>
          <Text style={styles.title} numberOfLines={1}>
            {notification.title}
          </Text>
          <Text style={styles.body} numberOfLines={2}>
            {notification.body}
          </Text>
        </View>
        <Pressable onPress={onDismiss} hitSlop={10} accessibilityLabel="Dismiss">
          <MaterialCommunityIcons name="close" size={18} color={colors.textMuted} />
        </Pressable>
      </PressableScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: "absolute",
    left: spacing.md,
    right: spacing.md,
  },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.card,
    borderColor: colors.accent,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    // A soft shadow so it floats above the screen.
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  textBox: {
    flex: 1,
    gap: 2,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  body: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
});
