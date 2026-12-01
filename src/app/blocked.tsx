import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from "react-native";
import Animated, { FadeOutLeft, LinearTransition } from "react-native-reanimated";

import { Appear } from "@/components/appear";
import { Avatar } from "@/components/avatar";
import { EmptyState } from "@/components/empty-state";
import { PressableScale } from "@/components/pressable-scale";
import { SkeletonList } from "@/components/skeleton";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { fetchBlockedChats, setChatBlocked, useChat } from "@/lib/chat";
import { buzzSuccess } from "@/lib/haptics";

type Blocked = Awaited<ReturnType<typeof fetchBlockedChats>>[number];

// ☰ -> Blocked accounts: everyone you blocked; Unblock right here.
export default function BlockedScreen() {
  const { refreshBadge } = useChat();
  const [rows, setRows] = useState<Blocked[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    fetchBlockedChats()
      .then(setRows)
      .catch((e: Error) => setError(e.message));
  }, []);
  useFocusEffect(load);

  async function unblock(id: string) {
    setBusy(id);
    setError(null);
    try {
      await setChatBlocked(id, false);
      buzzSuccess();
      setRows((list) => list?.filter((r) => r.id !== id) ?? list);
      refreshBadge();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't unblock.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={styles.screen}>
      <Text style={styles.note}>Blocked accounts can&apos;t message or call you. They aren&apos;t told that you blocked them.</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {!rows ? (
        <SkeletonList count={4} />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(r) => r.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<EmptyState icon="account-check-outline" title="Nobody blocked" text="Block someone from the ⋯ menu in your chat with them." />}
          renderItem={({ item, index }) => (
            <Animated.View exiting={FadeOutLeft.duration(220)} layout={LinearTransition.duration(220)}>
              <Appear index={Math.min(index, 8)}>
                <View style={styles.row}>
                  <Avatar path={item.avatar_path} name={item.title.replace(/^@/, "")} size={46} />
                  <View style={styles.flex1}>
                    <Text style={styles.name} numberOfLines={1}>
                      {item.title}
                    </Text>
                    {item.username && item.title !== `@${item.username}` ? <Text style={styles.sub}>@{item.username}</Text> : null}
                  </View>
                  <PressableScale style={styles.button} onPress={() => unblock(item.id)} disabled={busy !== null}>
                    {busy === item.id ? <ActivityIndicator size="small" color={colors.accent} /> : <Text style={styles.buttonText}>Unblock</Text>}
                  </PressableScale>
                </View>
              </Appear>
            </Animated.View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  note: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  error: {
    color: colors.danger,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  list: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
  },
  flex1: {
    flex: 1,
  },
  name: {
    color: colors.text,
    fontWeight: "800",
    fontSize: fontSize.md,
  },
  sub: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  button: {
    borderColor: colors.accent,
    borderWidth: 1.5,
    borderRadius: radius.pill,
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
  },
  buttonText: {
    color: colors.accent,
    fontWeight: "800",
  },
});
