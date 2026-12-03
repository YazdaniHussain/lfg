import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, { Easing, FadeInDown } from "react-native-reanimated";

import { Avatar } from "@/components/avatar";
import { PressableScale } from "@/components/pressable-scale";
import { RequirePlayer } from "@/components/require-player";
import { colors, fontSize, noFocusRing, radius, spacing } from "@/constants/theme";
import { searchPlayers, type PlayerSearchResult } from "@/lib/profiles";

export default function SearchScreen() {
  return (
    <RequirePlayer action="search players" allowOwners>
      <Search />
    </RequirePlayer>
  );
}

function Search() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PlayerSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clean = query.trim();

  // Search 300 ms after typing stops (not on every key press).
  useEffect(() => {
    if (clean.length < 2) return;
    let ignore = false;
    const timer = setTimeout(() => {
      searchPlayers(clean)
        .then((rows) => {
          if (!ignore) {
            setResults(rows);
            setError(null);
          }
        })
        .catch((e: Error) => {
          if (!ignore) setError(e.message);
        })
        .finally(() => {
          if (!ignore) setSearching(false);
        });
    }, 300);
    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [clean]);

  function onChange(text: string) {
    setQuery(text);
    const next = text.trim();
    setSearching(next.length >= 2);
    if (next.length < 2) setResults([]);
  }

  return (
    <View style={styles.screen}>
      <View style={styles.searchBox}>
        <MaterialCommunityIcons name="magnify" size={22} color={colors.accent} />
        <TextInput
          value={query}
          onChangeText={onChange}
          placeholder="Search players by username"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus
          style={[styles.input, noFocusRing]}
        />
        {searching ? <ActivityIndicator size="small" color={colors.accent} /> : null}
      </View>

      <FlatList
        data={clean.length >= 2 ? results : []}
        keyExtractor={(r) => r.username}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <View style={styles.empty}>
            <MaterialCommunityIcons name="account-search-outline" size={48} color={colors.textMuted} />
            <Text style={styles.muted}>
              {error
                ? error
                : clean.length < 2
                  ? "Type at least 2 letters of a username."
                  : searching
                    ? "Searching..."
                    : `No players match "${clean}".`}
            </Text>
          </View>
        }
        renderItem={({ item, index }) => (
          <Animated.View
            entering={FadeInDown.delay(Math.min(index, 8) * 40)
              .duration(250)
              .easing(Easing.out(Easing.cubic))}
          >
            <PressableScale
              style={styles.row}
              onPress={() => router.push({ pathname: "/u/[username]", params: { username: item.username } })}
            >
              <Avatar path={item.avatar_path} name={item.username} size={44} />
              <Text style={styles.username}>@{item.username}</Text>
              {item.is_private ? <MaterialCommunityIcons name="lock-outline" size={18} color={colors.textMuted} /> : null}
              <MaterialCommunityIcons name="chevron-right" size={22} color={colors.textMuted} />
            </PressableScale>
          </Animated.View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    margin: spacing.lg,
    marginBottom: spacing.sm,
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
    outlineWidth: 0,
  },
  list: {
    padding: spacing.lg,
    gap: spacing.sm,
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
    flex: 1,
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "800",
  },
  empty: {
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xxl,
  },
  muted: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    textAlign: "center",
  },
});
