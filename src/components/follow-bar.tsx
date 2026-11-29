import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { setFollowPlayer } from "@/lib/follows";

type Props = {
  username: string;
  followers: number;
  following: number;
  iFollow: boolean;
  isMe: boolean;
  listsHidden: boolean; // someone else's private account: counts only, no lists
};

// "12 Followers · 8 Following" (tap to see the lists) and a Follow button.
// The button changes straight away; if the database says no, it changes back.
export function FollowBar({ username, followers, following, iFollow, isMe, listsHidden }: Props) {
  const [follows, setFollows] = useState(iFollow);
  const [count, setCount] = useState(followers);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    const next = !follows;
    setFollows(next);
    setCount((n) => n + (next ? 1 : -1));
    setBusy(true);
    setError(null);
    try {
      await setFollowPlayer(username, next);
    } catch (e) {
      setFollows(!next); // undo
      setCount((n) => n + (next ? -1 : 1));
      setError(e instanceof Error ? e.message : "Couldn't update.");
    } finally {
      setBusy(false);
    }
  }

  const openList = (kind: "followers" | "following") =>
    listsHidden ? undefined : () => router.push({ pathname: "/follows/[username]", params: { username, kind } });

  return (
    <View style={styles.wrap}>
      <View style={styles.counts}>
        <Count value={count} label={count === 1 ? "Follower" : "Followers"} onPress={openList("followers")} />
        <View style={styles.divider} />
        <Count value={following} label="Following" onPress={openList("following")} />
      </View>

      {!isMe ? (
        <PressableScale style={[styles.button, follows && styles.buttonOn]} onPress={toggle} disabled={busy}>
          {busy ? (
            <ActivityIndicator size="small" color={follows ? colors.accent : colors.onAccent} />
          ) : (
            // Plain views here: a re-keyed "entering" fade inside the animated
            // button could stay invisible on some Android phones.
            <View style={styles.buttonInner}>
              <MaterialCommunityIcons
                name={follows ? "account-check" : "account-plus"}
                size={18}
                color={follows ? colors.accent : colors.onAccent}
              />
              <Text style={[styles.buttonText, follows && styles.buttonTextOn]}>{follows ? "Following" : "Follow"}</Text>
            </View>
          )}
        </PressableScale>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

function Count({ value, label, onPress }: { value: number; label: string; onPress?: () => void }) {
  return (
    <PressableScale style={styles.count} onPress={onPress} disabled={!onPress}>
      <Text style={styles.countValue}>{value}</Text>
      <Text style={styles.countLabel}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.md,
    alignItems: "center",
  },
  counts: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xl,
  },
  count: {
    alignItems: "center",
    minWidth: 80,
  },
  countValue: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "900",
  },
  countLabel: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  divider: {
    width: 1,
    height: 28,
    backgroundColor: colors.border,
  },
  button: {
    alignSelf: "stretch",
    alignItems: "center",
    justifyContent: "center",
    height: 40,
    borderRadius: radius.sm,
    backgroundColor: colors.accent,
  },
  buttonOn: {
    // Following: outlined in the accent colour (clear on every theme)
    backgroundColor: "transparent",
    borderColor: colors.accent,
    borderWidth: 1.5,
  },
  buttonInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  buttonText: {
    color: colors.onAccent,
    fontSize: fontSize.md,
    fontWeight: "900",
  },
  buttonTextOn: {
    color: colors.accent,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.sm,
  },
});
