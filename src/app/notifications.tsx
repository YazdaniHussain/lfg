import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, Stack, type Href } from "expo-router";
import { useEffect, useState, type ComponentProps } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, FadeInDown, LinearTransition } from "react-native-reanimated";

import { Appear } from "@/components/appear";
import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { NOTIFICATION_ICONS, timeAgo, type AppNotification } from "@/lib/notification-types";
import { fetchNotifications, useNotifications } from "@/lib/notifications";

type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];

export default function NotificationsScreen() {
  const { latest, unreadCount, markRead, markAllRead } = useNotifications();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchNotifications()
      .then(setItems)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  // A notification that arrives while the inbox is open slides in at the top.
  const shown = latest && !items.some((n) => n.id === latest.id) ? [latest, ...items] : items;

  async function open(item: AppNotification) {
    if (!item.read_at) {
      setItems((list) => list.map((n) => (n.id === item.id ? { ...n, read_at: new Date().toISOString() } : n)));
      markRead(item.id).catch(() => {});
    }
    if (item.link) router.push(item.link as Href);
  }

  async function readAll() {
    const now = new Date().toISOString();
    setItems((list) => list.map((n) => (n.read_at ? n : { ...n, read_at: now })));
    try {
      await markAllRead();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't mark as read.");
    }
  }

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () =>
            unreadCount > 0 ? (
              <Pressable onPress={readAll} hitSlop={8} style={styles.headerButton}>
                <Text style={styles.headerButtonText}>Mark all as read</Text>
              </Pressable>
            ) : null,
        }}
      />
      {loading ? (
        <ActivityIndicator style={styles.centre} size="large" color={colors.accent} />
      ) : (
        <FlatList
          style={styles.screen}
          contentContainerStyle={styles.content}
          data={shown}
          keyExtractor={(n) => n.id}
          ListHeaderComponent={error ? <Text style={styles.error}>{error}</Text> : undefined}
          ListEmptyComponent={
            <Appear index={0} style={styles.empty}>
              <MaterialCommunityIcons name="bell-sleep-outline" size={56} color={colors.textMuted} />
              <Text style={styles.emptyTitle}>All quiet</Text>
              <Text style={styles.muted}>Joins, bookings and turf updates will show up here.</Text>
            </Appear>
          }
          renderItem={({ item, index }) => (
            // layout: when a new one arrives, the rest glide down smoothly.
            <Animated.View
              entering={FadeInDown.delay(Math.min(index, 8) * 40).duration(280).easing(Easing.out(Easing.cubic))}
              layout={LinearTransition.duration(250)}
            >
              <NotificationRow item={item} onPress={() => open(item)} />
            </Animated.View>
          )}
        />
      )}
    </>
  );
}

function NotificationRow({ item, onPress }: { item: AppNotification; onPress: () => void }) {
  const unread = !item.read_at;
  const icon = (NOTIFICATION_ICONS[item.kind] ?? "bell-outline") as IconName;

  return (
    <PressableScale style={[styles.row, unread && styles.rowUnread]} onPress={onPress}>
      <View style={[styles.iconCircle, unread && styles.iconCircleUnread]}>
        <MaterialCommunityIcons name={icon} size={20} color={unread ? colors.onAccent : colors.textMuted} />
      </View>
      <View style={styles.textBox}>
        <View style={styles.titleRow}>
          <Text style={[styles.title, !unread && styles.titleRead]} numberOfLines={1}>
            {item.title}
          </Text>
          <Text style={styles.time}>{timeAgo(item.created_at)}</Text>
        </View>
        <Text style={styles.body}>{item.body}</Text>
      </View>
      {unread ? <View style={styles.dot} /> : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
  centre: {
    flex: 1,
    backgroundColor: colors.background,
  },
  headerButton: {
    paddingHorizontal: spacing.lg,
  },
  headerButtonText: {
    color: colors.accent,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.md,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  rowUnread: {
    borderColor: colors.accent,
    borderLeftWidth: 4,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  iconCircleUnread: {
    backgroundColor: colors.accent,
  },
  textBox: {
    flex: 1,
    gap: 2,
  },
  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  title: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  titleRead: {
    fontWeight: "600",
    color: colors.textMuted,
  },
  time: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  body: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.accent,
    marginTop: 6,
  },
  empty: {
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xxl,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "800",
  },
  muted: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    textAlign: "center",
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.md,
    marginBottom: spacing.sm,
  },
});
