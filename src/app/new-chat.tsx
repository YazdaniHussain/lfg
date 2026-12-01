import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, StyleSheet, Text, TextInput, View } from "react-native";

import { Appear } from "@/components/appear";
import { Avatar } from "@/components/avatar";
import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, noFocusRing, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { openChatWithPlayer } from "@/lib/chat";
import { searchPlayers, type PlayerSearchResult } from "@/lib/profiles";

// New message: find a player by @username and open (or reopen) your chat.
// If they don't follow you, it arrives as a request (like Instagram).
// Owners are messaged from their turf page or their owner page.
export default function NewChatScreen() {
  const { profile } = useAuth();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<PlayerSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [opening, setOpening] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const clean = q.trim().replace(/^@/, "").toLowerCase();

  useEffect(() => {
    if (clean.length < 2) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      setSearching(true);
      searchPlayers(clean)
        .then((rows) => {
          if (!cancelled) setResults(rows.filter((r) => r.username !== profile?.username));
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [clean, profile?.username]);

  async function open(username: string) {
    setOpening(username);
    setError(null);
    try {
      const id = await openChatWithPlayer(username);
      router.replace({ pathname: "/chat/[id]", params: { id } });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't open the chat.");
    } finally {
      setOpening(null);
    }
  }

  return (
    <View style={styles.screen}>
      <View style={styles.search}>
        <MaterialCommunityIcons name="at" size={20} color={colors.accent} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Search players by username"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus
          style={[styles.input, noFocusRing]}
        />
        {searching ? <ActivityIndicator size="small" color={colors.accent} /> : null}
      </View>
      <PressableScale style={styles.groupRow} onPress={() => router.replace("/new-group")}>
        <View style={styles.groupIcon}>
          <MaterialCommunityIcons name="account-group" size={22} color={colors.onAccent} />
        </View>
        <Text style={styles.username}>New group</Text>
        <View style={styles.flex1} />
        <MaterialCommunityIcons name="chevron-right" size={22} color={colors.textMuted} />
      </PressableScale>
      <Text style={styles.hint}>To message a turf, open it and tap Message. That goes straight to its owner.</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <FlatList
        data={clean.length >= 2 ? results : []}
        keyExtractor={(r) => r.username}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          clean.length >= 2 && !searching ? <Text style={styles.hint}>No players found.</Text> : undefined
        }
        renderItem={({ item, index }) => (
          <Appear index={Math.min(index, 8)}>
            <PressableScale style={styles.row} onPress={() => open(item.username)} disabled={opening !== null}>
              <Avatar path={item.avatar_path} name={item.username} size={44} />
              <Text style={styles.username}>@{item.username}</Text>
              {item.is_private ? <MaterialCommunityIcons name="lock-outline" size={16} color={colors.textMuted} /> : null}
              <View style={styles.flex1} />
              {opening === item.username ? (
                <ActivityIndicator size="small" color={colors.accent} />
              ) : (
                <MaterialCommunityIcons name="message-text-outline" size={20} color={colors.accent} />
              )}
            </PressableScale>
          </Appear>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.card,
    borderColor: colors.accent,
    borderWidth: 1.5,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
  },
  input: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.lg,
    paddingVertical: spacing.md,
  },
  groupRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
  },
  groupIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  hint: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    textAlign: "center",
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.sm,
    textAlign: "center",
  },
  list: {
    gap: spacing.sm,
    paddingTop: spacing.sm,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  username: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  flex1: {
    flex: 1,
  },
});
