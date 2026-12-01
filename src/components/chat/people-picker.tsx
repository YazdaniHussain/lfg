import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, { FadeIn, ZoomIn, ZoomOut } from "react-native-reanimated";

import { Avatar } from "@/components/avatar";
import { colors, fontSize, noFocusRing, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { searchPlayers, type PlayerSearchResult } from "@/lib/profiles";

// Pick several players by @username: search, tap to add (chips on top,
// tap a chip to remove). Used for new groups and "Add members".
export function PeoplePicker({
  picked,
  onChange,
  exclude = [],
}: {
  picked: string[];
  onChange: (usernames: string[]) => void;
  exclude?: string[];
}) {
  const { profile } = useAuth();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<PlayerSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const clean = q.trim().replace(/^@/, "").toLowerCase();
  const skip = exclude.join(","); // compared as text, so a new array doesn't restart the search

  useEffect(() => {
    if (clean.length < 2) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      setSearching(true);
      searchPlayers(clean)
        .then((rows) => {
          if (!cancelled) setResults(rows.filter((r) => r.username !== profile?.username && !skip.split(",").includes(r.username)));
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
  }, [clean, profile?.username, skip]);

  const toggle = (u: string) => onChange(picked.includes(u) ? picked.filter((x) => x !== u) : [...picked, u]);

  return (
    <View style={styles.wrap}>
      {picked.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {picked.map((u) => (
            <Animated.View key={u} entering={ZoomIn.duration(180)} exiting={ZoomOut.duration(150)}>
              <Pressable onPress={() => toggle(u)} style={styles.chip}>
                <Text style={styles.chipText}>@{u}</Text>
                <MaterialCommunityIcons name="close" size={14} color={colors.onAccent} />
              </Pressable>
            </Animated.View>
          ))}
        </ScrollView>
      ) : null}
      <View style={styles.search}>
        <MaterialCommunityIcons name="at" size={20} color={colors.accent} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Search players by username"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          style={[styles.input, noFocusRing]}
        />
        {searching ? <ActivityIndicator size="small" color={colors.accent} /> : null}
      </View>
      {clean.length >= 2
        ? results.map((r) => {
            const on = picked.includes(r.username);
            return (
              <Animated.View key={r.username} entering={FadeIn.duration(150)}>
                <Pressable onPress={() => toggle(r.username)} style={[styles.row, on && styles.rowOn]}>
                  <Avatar path={r.avatar_path} name={r.username} size={38} />
                  <Text style={styles.username}>@{r.username}</Text>
                  <MaterialCommunityIcons
                    name={on ? "check-circle" : "plus-circle-outline"}
                    size={24}
                    color={on ? colors.accent : colors.textMuted}
                  />
                </Pressable>
              </Animated.View>
            );
          })
        : null}
      {clean.length >= 2 && !searching && !results.length ? <Text style={styles.hint}>No players found.</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.sm,
  },
  chips: {
    gap: spacing.xs,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: 5,
    paddingHorizontal: spacing.md,
  },
  chipText: {
    color: colors.onAccent,
    fontWeight: "800",
    fontSize: fontSize.sm,
  },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderWidth: 1.5,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
  },
  input: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.md,
    paddingVertical: spacing.sm,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.sm,
    borderRadius: radius.md,
  },
  rowOn: {
    backgroundColor: colors.accentSurface,
  },
  username: {
    flex: 1,
    color: colors.text,
    fontWeight: "800",
    fontSize: fontSize.md,
  },
  hint: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    textAlign: "center",
  },
});
