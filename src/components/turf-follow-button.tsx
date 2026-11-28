import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { fetchTurfFollow, setFollowTurf } from "@/lib/follows";

// "♡ Follow · 12" on the turf page. Anyone logged in can follow (players and
// owners), except the turf's own owner; logged-out visitors just see the count.
// Followers hear about new tournaments and updates.
export function TurfFollowButton({ turfId }: { turfId: string }) {
  const { session } = useAuth();
  const [isOwn, setIsOwn] = useState(false);
  const canFollow = !!session && !isOwn;
  const [following, setFollowing] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetchTurfFollow(turfId)
      .then((f) => {
        setFollowing(f.i_follow);
        setCount(f.followers);
        setIsOwn(f.is_own);
      })
      .catch(() => setCount(null));
  }, [turfId]);

  async function toggle() {
    const next = !following;
    setFollowing(next); // change straight away; undo if the database says no
    setCount((n) => (n ?? 0) + (next ? 1 : -1));
    setBusy(true);
    try {
      setCount(await setFollowTurf(turfId, next));
    } catch {
      setFollowing(!next);
      setCount((n) => (n ?? 0) + (next ? -1 : 1));
    } finally {
      setBusy(false);
    }
  }

  if (count === null) return null;

  if (!canFollow) {
    return (
      <View style={styles.pill}>
        <MaterialCommunityIcons name="heart-outline" size={16} color={colors.textMuted} />
        <Text style={styles.text}>{count}</Text>
      </View>
    );
  }

  return (
    <PressableScale style={[styles.pill, following && styles.pillOn]} onPress={toggle} disabled={busy}>
      <Animated.View key={String(following)} entering={FadeIn.duration(180)}>
        <MaterialCommunityIcons
          name={following ? "heart" : "heart-outline"}
          size={16}
          color={following ? colors.onAccent : colors.accent}
        />
      </Animated.View>
      <Text style={[styles.text, following && styles.textOn]}>
        {following ? "Following" : "Follow"} · {count}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    borderColor: colors.accent,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  pillOn: {
    backgroundColor: colors.accent,
  },
  text: {
    color: colors.accent,
    fontSize: fontSize.sm,
    fontWeight: "800",
  },
  textOn: {
    color: colors.onAccent,
  },
});
