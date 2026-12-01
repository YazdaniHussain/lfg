import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown, ZoomIn } from "react-native-reanimated";

import { Avatar } from "@/components/avatar";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { groupByInvite, joinGroupByInvite } from "@/lib/groups";
import { buzzSuccess } from "@/lib/haptics";

type Preview = Awaited<ReturnType<typeof groupByInvite>>;

// A group invite link: see the group, then Join.
export default function GroupInviteScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { session } = useAuth();
  const [group, setGroup] = useState<Preview | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    groupByInvite(code)
      .then(setGroup)
      .catch(() => setGroup(null));
  }, [code, session]);

  async function join() {
    setBusy(true);
    setError(null);
    try {
      const id = await joinGroupByInvite(code);
      buzzSuccess();
      router.replace({ pathname: "/chat/[id]", params: { id } });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't join.");
    } finally {
      setBusy(false);
    }
  }

  if (!session) {
    return (
      <View style={styles.screen}>
        <Text style={styles.title}>Log in to join this group</Text>
        <Pressable style={styles.button} onPress={() => router.push("/login")}>
          <Text style={styles.buttonText}>Log in</Text>
        </Pressable>
      </View>
    );
  }
  if (group === undefined) return <ActivityIndicator color={colors.accent} style={styles.screen} />;
  if (!group) {
    return (
      <View style={styles.screen}>
        <MaterialCommunityIcons name="link-variant-off" size={44} color={colors.textMuted} />
        <Text style={styles.title}>This invite link isn&apos;t valid any more</Text>
        <Text style={styles.sub}>Ask the group admin for a new link.</Text>
      </View>
    );
  }
  return (
    <View style={styles.screen}>
      <Animated.View entering={ZoomIn.duration(300)}>
        <Avatar path={group.avatar_path} name={group.name} size={96} />
      </Animated.View>
      <Animated.Text entering={FadeInDown.delay(80)} style={styles.title}>
        {group.name}
      </Animated.Text>
      <Text style={styles.sub}>Group · {group.members} members</Text>
      {group.description ? <Text style={styles.description}>{group.description}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Pressable style={styles.button} onPress={group.already_in ? () => router.replace({ pathname: "/chat/[id]", params: { id: group.id } }) : join} disabled={busy}>
        {busy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={styles.buttonText}>{group.already_in ? "Open group" : "Join group"}</Text>}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    padding: spacing.xl,
    backgroundColor: colors.background,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "900",
    textAlign: "center",
    marginTop: spacing.sm,
  },
  sub: {
    color: colors.textMuted,
    textAlign: "center",
  },
  description: {
    color: colors.text,
    textAlign: "center",
    marginTop: spacing.sm,
  },
  error: {
    color: colors.danger,
    textAlign: "center",
  },
  button: {
    marginTop: spacing.lg,
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl * 1.5,
  },
  buttonText: {
    color: colors.onAccent,
    fontWeight: "900",
    fontSize: fontSize.md,
  },
});
