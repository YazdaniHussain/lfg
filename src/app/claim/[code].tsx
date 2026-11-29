import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { Appear } from "@/components/appear";
import { PrimaryButton } from "@/components/form/primary-button";
import { PlayerDots } from "@/components/games/player-dots";
import { RequirePlayer } from "@/components/require-player";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { buzzSuccess } from "@/lib/haptics";
import { claimSpotByCode, fetchBookingPreview, type BookingPreview } from "@/lib/games";
import { formatDay, formatTimeRange } from "@/lib/time";

// Opened from a shared pass link (/claim/LFG-7Q2K9C) or by typing a code in
// My games. A friend taps "I'm playing in this booking" to add themselves.
export default function ClaimScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  return (
    <RequirePlayer action="join this booking">
      <Claim code={decodeURIComponent(code ?? "").toUpperCase()} />
    </RequirePlayer>
  );
}

function Claim({ code }: { code: string }) {
  const [preview, setPreview] = useState<BookingPreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [claiming, setClaiming] = useState(false);
  const [claimedBookingId, setClaimedBookingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadedAt, setLoadedAt] = useState(0); // when the preview arrived: decides "game over"

  useEffect(() => {
    fetchBookingPreview(code)
      .then((row) => {
        setPreview(row);
        setLoadedAt(Date.now());
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [code]);

  if (loading) {
    return <ActivityIndicator style={styles.centre} size="large" color={colors.accent} />;
  }
  if (!preview) {
    return <Message text={error ?? `No booking found for ${code}. Check the letters and numbers.`} />;
  }

  const openSpots = Math.max(0, preview.players - preview.joined);
  const over = new Date(preview.ends_at).getTime() < loadedAt;

  async function handleClaim() {
    setClaiming(true);
    setError(null);
    try {
      const bookingId = await claimSpotByCode(code);
      setClaimedBookingId(bookingId);
      buzzSuccess();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't join this booking.");
    } finally {
      setClaiming(false);
    }
  }

  // Friendly checks; the database checks all of them again when you tap.
  if (!claimedBookingId) {
    if (preview.status === "cancelled") return <Message text="This booking was cancelled." />;
    if (over) return <Message text="This game is already over." />;
    if (preview.i_am_in) {
      return (
        <Message text="You're already in this game.">
          <PrimaryButton title="Open My games" onPress={() => router.replace("/my-games")} />
        </Message>
      );
    }
  }

  const joined = claimedBookingId ? preview.joined + 1 : preview.joined;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Appear index={0}>
        <Text style={styles.kicker}>@{preview.payer ?? "a friend"} booked</Text>
        <Text style={styles.turf}>{preview.turf_name}</Text>
        <Text style={styles.when}>
          {formatDay(preview.starts_at)} · {formatTimeRange(preview.starts_at, preview.ends_at)}
        </Text>
      </Appear>

      <Appear index={1} style={styles.card}>
        <Text style={styles.cardLabel}>PLAYERS IN THIS BOOKING</Text>
        <PlayerDots
          players={preview.players}
          joined={joined}
          highlight={claimedBookingId ? preview.joined : null}
        />
        <Text style={styles.muted}>
          {joined} of {preview.players} on LFG
          {!claimedBookingId && openSpots > 0 ? ` · ${openSpots} still open` : ""}
        </Text>
        <Text style={styles.code}>{code}</Text>
      </Appear>

      {claimedBookingId ? (
        <Animated.View entering={FadeIn.delay(300).duration(300)} style={styles.section}>
          <Text style={styles.done}>You&apos;re in! 🎉</Text>
          <Text style={styles.mutedCentre}>
            It&apos;s in your My games now, and you&apos;ll hear if it&apos;s cancelled.
          </Text>
          <PrimaryButton
            title="Open my pass"
            onPress={() => router.replace({ pathname: "/pass/[bookingId]", params: { bookingId: claimedBookingId } })}
          />
        </Animated.View>
      ) : openSpots === 0 ? (
        <Text style={styles.mutedCentre}>All {preview.players} players in this booking have already joined.</Text>
      ) : (
        <Appear index={2} style={styles.section}>
          <PrimaryButton title="I'm playing in this booking" onPress={handleClaim} loading={claiming} />
          <Text style={styles.mutedCentre}>
            You&apos;ll get the game in My games and credit for playing. The payer gets a notification.
          </Text>
        </Appear>
      )}

      {error ? (
        <Animated.Text entering={FadeIn.duration(200)} style={styles.error}>
          {error}
        </Animated.Text>
      ) : null}
    </ScrollView>
  );
}

function Message({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <View style={styles.centre}>
      <Text style={styles.mutedCentre}>{text}</Text>
      {children ? <View style={styles.messageActions}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.xl,
    gap: spacing.xl,
  },
  centre: {
    flex: 1,
    backgroundColor: colors.background,
    justifyContent: "center",
    padding: spacing.xl,
    gap: spacing.lg,
  },
  messageActions: {
    gap: spacing.md,
  },
  kicker: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    fontWeight: "700",
  },
  turf: {
    color: colors.text,
    fontSize: fontSize.xxl,
    fontWeight: "900",
  },
  when: {
    color: colors.accent,
    fontSize: fontSize.lg,
    fontWeight: "700",
  },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardLabel: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "800",
    letterSpacing: 1.5,
  },
  code: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    letterSpacing: 2,
  },
  section: {
    gap: spacing.md,
  },
  done: {
    color: colors.accent,
    fontSize: 30,
    fontWeight: "900",
    textAlign: "center",
  },
  muted: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "600",
  },
  mutedCentre: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    textAlign: "center",
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.md,
    textAlign: "center",
  },
});
