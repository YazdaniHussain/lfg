import { useMemo, useState } from "react";
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { colors, fontSize, noFocusRing, radius, spacing } from "@/constants/theme";
// Every emoji (about 1,600, in 9 categories), from rn-emoji-keyboard's data
// file only: we draw the picker ourselves so it works the same everywhere.
import EMOJI_DATA from "rn-emoji-keyboard/lib/module/assets/emojis.json";

type EmojiItem = { emoji: string; name: string; keywords: string[] };
type Category = { title: string; data: EmojiItem[] };

const CATEGORIES = EMOJI_DATA as Category[];
const TABS: { id: string; icon: string }[] = [
  { id: "smileys_emotion", icon: "😀" },
  { id: "people_body", icon: "👋" },
  { id: "animals_nature", icon: "🐶" },
  { id: "food_drink", icon: "🍕" },
  { id: "travel_places", icon: "✈️" },
  { id: "activities", icon: "⚽" },
  { id: "objects", icon: "💡" },
  { id: "symbols", icon: "❤️" },
  { id: "flags", icon: "🏁" },
];
const COLUMNS = 8;

// Pick any emoji: category tabs, a search box, and a fast grid.
export function EmojiGrid({ onPick }: { onPick: (emoji: string) => void }) {
  const [tab, setTab] = useState(TABS[0].id);
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();

  const shown = useMemo(() => {
    if (query.length >= 2) {
      return CATEGORIES.flatMap((c) => c.data).filter(
        (e) => e.name.includes(query) || e.keywords.some((k) => k.toLowerCase().includes(query))
      );
    }
    return CATEGORIES.find((c) => c.title === tab)?.data ?? [];
  }, [tab, query]);

  return (
    <View style={styles.wrap}>
      <TextInput
        value={q}
        onChangeText={setQ}
        placeholder="Search emojis"
        placeholderTextColor={colors.textMuted}
        autoCapitalize="none"
        autoCorrect={false}
        style={[styles.search, noFocusRing]}
      />
      {query.length < 2 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
          {TABS.map((t) => (
            <Pressable key={t.id} onPress={() => setTab(t.id)} style={[styles.tab, tab === t.id && styles.tabOn]}>
              <Text style={styles.tabIcon}>{t.icon}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      <FlatList
        key={query.length >= 2 ? "search" : tab}
        data={shown}
        keyExtractor={(e) => e.emoji}
        numColumns={COLUMNS}
        style={query.length >= 2 ? styles.gridSearch : styles.grid}
        initialNumToRender={64}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={<Text style={styles.empty}>No emojis found.</Text>}
        renderItem={({ item }) => (
          <Pressable onPress={() => onPick(item.emoji)} style={({ pressed }) => [styles.cell, pressed && styles.cellPressed]} accessibilityLabel={item.name}>
            <Text style={styles.emoji}>{item.emoji}</Text>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.sm,
  },
  search: {
    color: colors.text,
    fontSize: fontSize.md,
    backgroundColor: colors.background,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  tabs: {
    gap: 4,
  },
  tab: {
    width: 40,
    height: 36,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  tabOn: {
    backgroundColor: colors.accentSurface,
  },
  tabIcon: {
    fontSize: 20,
  },
  grid: {
    height: 300,
  },
  gridSearch: {
    height: 180,
  },
  cell: {
    flex: 1 / COLUMNS,
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
  },
  cellPressed: {
    backgroundColor: colors.border,
  },
  emoji: {
    fontSize: 26,
  },
  empty: {
    color: colors.textMuted,
    textAlign: "center",
    padding: spacing.lg,
  },
});
