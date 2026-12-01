import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, { FadeIn, FadeInDown, LinearTransition } from "react-native-reanimated";

import { PeoplePicker } from "@/components/chat/people-picker";
import { colors, fontSize, noFocusRing, radius, spacing } from "@/constants/theme";
import { buzzSuccess } from "@/lib/haptics";
import { deleteStoryList, fetchMyStoryLists, saveStoryList, type StoryList } from "@/lib/stories";

type Draft = { id: string | null; name: string; usernames: string[] };

// Your story lists ("Football gang", "College"...): share a story with just
// the people in one list. Make as many as you like.
export default function StoryListsScreen() {
  const [lists, setLists] = useState<StoryList[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    fetchMyStoryLists()
      .then(setLists)
      .catch((e: Error) => setError(e.message));
  }, []);
  useFocusEffect(load);

  async function save() {
    if (!draft) return;
    setBusy(true);
    setError(null);
    try {
      await saveStoryList(draft.id, draft.name, draft.usernames);
      buzzSuccess();
      setDraft(null);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save the list.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.hint}>Share a story with just the people in one list. Only you can see your lists.</Text>

      {draft ? (
        <Animated.View entering={FadeIn.duration(180)} style={styles.card}>
          <TextInput
            value={draft.name}
            onChangeText={(name) => setDraft({ ...draft, name })}
            placeholder="List name, e.g. Football gang"
            placeholderTextColor={colors.textMuted}
            maxLength={40}
            style={[styles.input, noFocusRing]}
          />
          <PeoplePicker picked={draft.usernames} onChange={(usernames) => setDraft({ ...draft, usernames })} />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={styles.row}>
            <Pressable style={styles.button} onPress={save} disabled={busy}>
              {busy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={styles.buttonText}>Save list</Text>}
            </Pressable>
            <Pressable style={styles.ghost} onPress={() => setDraft(null)}>
              <Text style={styles.ghostText}>Cancel</Text>
            </Pressable>
          </View>
        </Animated.View>
      ) : (
        <Pressable style={styles.newList} onPress={() => setDraft({ id: null, name: "", usernames: [] })}>
          <MaterialCommunityIcons name="playlist-plus" size={22} color={colors.onAccent} />
          <Text style={styles.buttonText}>New list</Text>
        </Pressable>
      )}

      {!lists ? (
        <ActivityIndicator color={colors.accent} />
      ) : lists.length === 0 && !draft ? (
        <Text style={styles.hint}>No lists yet.</Text>
      ) : (
        lists.map((l, i) => (
          <Animated.View
            key={l.id}
            entering={FadeInDown.delay(i * 50).duration(220)}
            layout={LinearTransition.duration(200)}
            style={styles.listRow}
          >
            <MaterialCommunityIcons name="account-group-outline" size={24} color={colors.accent} />
            <Pressable style={styles.flex1} onPress={() => setDraft({ id: l.id, name: l.name, usernames: l.usernames })}>
              <Text style={styles.listName}>{l.name}</Text>
              <Text style={styles.hint} numberOfLines={1}>
                {l.members} {l.members === 1 ? "person" : "people"}
                {l.usernames.length ? ` · @${l.usernames.join(", @")}` : ""}
              </Text>
            </Pressable>
            <Pressable onPress={() => deleteStoryList(l.id).then(load)} hitSlop={8} accessibilityLabel={`Delete ${l.name}`}>
              <MaterialCommunityIcons name="delete-outline" size={22} color={colors.danger} />
            </Pressable>
          </Animated.View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  hint: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  card: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
  },
  input: {
    color: colors.text,
    fontSize: fontSize.md,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  row: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  button: {
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  buttonText: {
    color: colors.onAccent,
    fontWeight: "900",
  },
  ghost: {
    borderColor: colors.border,
    borderWidth: 1.5,
    borderRadius: radius.pill,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  ghostText: {
    color: colors.text,
    fontWeight: "800",
  },
  newList: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: spacing.md,
  },
  listRow: {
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
    gap: 2,
  },
  listName: {
    color: colors.text,
    fontWeight: "900",
    fontSize: fontSize.md,
  },
  error: {
    color: colors.danger,
  },
});
