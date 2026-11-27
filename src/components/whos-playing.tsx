import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { Easing, FadeIn } from "react-native-reanimated";

import { Avatar } from "@/components/avatar";
import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { fetchSlotPlayers, type SlotPlayer } from "@/lib/stats";

// "Who's playing": usernames only (never real names, gender, email or phone).
// Players who hide their username show as "Private player"; friends without
// the app are just a count.
export function WhosPlaying({ slotId }: { slotId: string }) {
  const [players, setPlayers] = useState<SlotPlayer[] | null>(null);
  const [guests, setGuests] = useState(0);

  useEffect(() => {
    fetchSlotPlayers(slotId)
      .then((r) => {
        setPlayers(r.players);
        setGuests(r.guests);
      })
      .catch(() => setPlayers([]));
  }, [slotId]);

  if (players === null || (players.length === 0 && guests === 0)) return null;

  return (
    <View style={styles.card}>
      <Text style={styles.title}>WHO&apos;S PLAYING</Text>
      <View style={styles.row}>
        {players.map((p, i) => (
          // Chips fade in one after another.
          <Animated.View
            key={`${p.username ?? "private"}-${i}`}
            entering={FadeIn.delay(i * 60).duration(250).easing(Easing.out(Easing.cubic))}
          >
            <PressableScale
              style={styles.chip}
              disabled={p.is_private || !p.username}
              onPress={() => router.push({ pathname: "/u/[username]", params: { username: p.username! } })}
            >
              {p.is_private ? (
                <View style={styles.privateIcon}>
                  <MaterialCommunityIcons name="incognito" size={14} color={colors.textMuted} />
                </View>
              ) : (
                <Avatar path={p.avatar_path} name={p.username ?? "?"} size={22} />
              )}
              <Text style={[styles.name, p.is_private && styles.private]}>
                {p.is_private ? "Private player" : `@${p.username}`}
              </Text>
            </PressableScale>
          </Animated.View>
        ))}
        {guests > 0 ? (
          <View style={[styles.chip, styles.guestChip]}>
            <Text style={styles.private}>
              +{guests} {guests === 1 ? "guest" : "guests"}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  title: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "800",
    letterSpacing: 1.5,
  },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.background,
    borderRadius: radius.pill,
    paddingVertical: 4,
    paddingLeft: 4,
    paddingRight: spacing.md,
  },
  guestChip: {
    paddingLeft: spacing.md,
  },
  privateIcon: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  name: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
  private: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
});
