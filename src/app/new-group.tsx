import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

import { PeoplePicker } from "@/components/chat/people-picker";
import { colors, fontSize, noFocusRing, radius, spacing } from "@/constants/theme";
import { createGroup } from "@/lib/groups";
import { buzzSuccess } from "@/lib/haptics";

// New group: a name, an optional description, the people, and who can send
// messages (everyone by default). You become its first admin.
export default function NewGroupScreen() {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [people, setPeople] = useState<string[]>([]);
  const [onlyAdmins, setOnlyAdmins] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    if (!name.trim()) {
      setError("Give the group a name.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const id = await createGroup({ name: name.trim(), description: description.trim(), usernames: people, onlyAdminsMessage: onlyAdmins });
      buzzSuccess();
      router.replace({ pathname: "/chat/[id]", params: { id } });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't create the group.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Animated.View entering={FadeInDown.duration(250)} style={styles.card}>
          <Text style={styles.label}>Group name</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="e.g. Sunday 6 AM football"
            placeholderTextColor={colors.textMuted}
            maxLength={60}
            style={[styles.input, noFocusRing]}
          />
          <Text style={styles.label}>Description (optional)</Text>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="What's this group for?"
            placeholderTextColor={colors.textMuted}
            maxLength={500}
            multiline
            style={[styles.input, styles.multi, noFocusRing]}
          />
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(70).duration(250)} style={styles.card}>
          <Text style={styles.label}>People {people.length ? `(${people.length})` : ""}</Text>
          <PeoplePicker picked={people} onChange={setPeople} />
          <Text style={styles.hint}>You can add more later, or share an invite link.</Text>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(140).duration(250)} style={[styles.card, styles.row]}>
          <MaterialCommunityIcons name="message-lock-outline" size={22} color={colors.accent} />
          <View style={styles.flex1}>
            <Text style={styles.rowTitle}>Only admins can send messages</Text>
            <Text style={styles.hint}>Off: everyone can send messages (you can change this later).</Text>
          </View>
          <Switch value={onlyAdmins} onValueChange={setOnlyAdmins} trackColor={{ false: colors.border, true: colors.accent }} thumbColor={colors.text} />
        </Animated.View>

        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Pressable onPress={create} disabled={busy} style={[styles.button, busy && styles.dim]}>
          {busy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={styles.buttonText}>Create group</Text>}
        </Pressable>
      </ScrollView>
    </View>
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
  card: {
    padding: spacing.md,
    gap: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
  },
  label: {
    color: colors.text,
    fontWeight: "900",
    fontSize: fontSize.md,
  },
  input: {
    color: colors.text,
    fontSize: fontSize.md,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  multi: {
    minHeight: 70,
    textAlignVertical: "top",
  },
  hint: {
    color: colors.textMuted,
    fontSize: 12,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
  },
  flex1: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    color: colors.text,
    fontWeight: "800",
    fontSize: fontSize.md,
  },
  error: {
    color: colors.danger,
    textAlign: "center",
  },
  button: {
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: spacing.md,
    alignItems: "center",
  },
  dim: {
    opacity: 0.6,
  },
  buttonText: {
    color: colors.onAccent,
    fontWeight: "900",
    fontSize: fontSize.md,
  },
});
