import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, FadeIn, FadeInDown } from "react-native-reanimated";

import { Appear } from "@/components/appear";
import { PrintReveal } from "@/components/booking/print-reveal";
import { PrimaryButton } from "@/components/form/primary-button";
import { CancelledStamp } from "@/components/games/cancelled-stamp";
import { PressableScale } from "@/components/pressable-scale";
import { ShareWhatsAppButton } from "@/components/share-whatsapp-button";
import { WhosPlaying } from "@/components/whos-playing";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import {
  canCancel,
  cancelBooking,
  fetchMyGame,
  groupOf,
  isPayer,
  leaveBookingSpot,
  type MyGame,
} from "@/lib/games";
import { directionsUrl, openDirections } from "@/lib/navigation";
import { formatRupees } from "@/lib/pricing";
import { claimLink } from "@/lib/share";
import { formatDay, formatTimeRange } from "@/lib/time";

// The booking pass: like a movie ticket, one code for everyone in the booking.
export default function PassScreen() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const { session } = useAuth();
  const [game, setGame] = useState<MyGame | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [justCancelled, setJustCancelled] = useState(false); // play the stamp only then
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    fetchMyGame(bookingId)
      .then(setGame)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [bookingId]);

  if (loading) {
    return <ActivityIndicator style={styles.centre} size="large" color={colors.accent} />;
  }
  if (!game || !game.slot) {
    return (
      <View style={styles.centre}>
        <Text style={styles.muted}>{error ?? "This booking isn't available."}</Text>
      </View>
    );
  }

  const slot = game.slot;
  const group = groupOf(game);
  const cancelled = game.status === "cancelled";
  const payer = isPayer(game, session?.user.id); // false = you joined with the code
  const allowed = payer && canCancel(game);
  const what =
    slot.mode === "group" && game.role === "host"
      ? `Whole turf · ${slot.visibility === "open" ? "Open to others" : "Private"}`
      : `${game.spots} ${game.spots === 1 ? "spot" : "spots"}`;
  const amountText = game.amount === 0 ? "Free" : formatRupees(game.amount);

  // The text that goes into WhatsApp; the user picks the chat and taps send.
  const passText = [
    "LFG booking pass",
    slot.turf.name,
    `${formatDay(slot.starts_at)}, ${formatTimeRange(slot.starts_at, slot.ends_at)}`,
    `Code: ${game.code}`,
    `${game.spots} ${game.spots === 1 ? "player" : "players"} · ${amountText}`,
    `Directions: ${directionsUrl(slot.turf.lat, slot.turf.lng)}`,
    // Friends with the app tap this to add themselves ("I'm playing").
    ...(payer && game.spots > 1 ? [`Playing with me? Add yourself on LFG: ${claimLink(game.code)}`] : []),
  ].join("\n");

  async function handleCancel() {
    if (!game) return;
    setCancelling(true);
    setError(null);
    try {
      await cancelBooking(game.id);
      setGame({ ...game, status: "cancelled", payment_status: "refunded" });
      setJustCancelled(true);
      setConfirming(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't cancel.");
    } finally {
      setCancelling(false);
    }
  }

  async function handleLeave() {
    if (!game) return;
    setLeaving(true);
    setError(null);
    try {
      await leaveBookingSpot(game.id);
      router.back(); // it's no longer one of your games
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't leave this booking.");
      setLeaving(false);
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {!payer ? (
        <Appear index={0} style={styles.friendTag}>
          <MaterialCommunityIcons name="account-multiple-check" size={16} color={colors.onAccent} />
          <Text style={styles.friendTagText}>You joined this booking with its code</Text>
        </Appear>
      ) : null}
      <PrintReveal delayMs={150}>
        <View style={[styles.ticket, cancelled && styles.ticketCancelled]}>
          <Text style={styles.turf}>{slot.turf.name}</Text>
          <Text style={styles.when}>
            {formatDay(slot.starts_at)} · {formatTimeRange(slot.starts_at, slot.ends_at)}
          </Text>
          <Text style={styles.address}>{slot.turf.address}</Text>

          <View style={styles.tear} />

          <Text style={styles.codeLabel}>BOOKING CODE</Text>
          <Text style={[styles.code, cancelled && styles.codeCancelled]} selectable>
            {game.code}
          </Text>
          <Text style={styles.muted}>
            {cancelled
              ? "This booking was cancelled and refunded."
              : "Show this at the turf. It works for everyone in this booking."}
          </Text>

          <View style={styles.tear} />

          <Row label="Booking" value={what} />
          <Row label="Players" value={String(game.spots)} />
          {payer ? <Row label={cancelled ? "Refunded" : "Paid"} value={amountText} /> : null}
          <Row label="Status" value={cancelled ? "Cancelled" : group === "past" ? "Played" : "Confirmed"} />

          {cancelled ? <CancelledStamp animate={justCancelled} /> : null}
        </View>
      </PrintReveal>

      {!cancelled ? (
        <Appear index={2}>
          <WhosPlaying slotId={slot.id} />
        </Appear>
      ) : null}

      {!cancelled ? (
        <Appear index={3} style={styles.actions}>
          <PressableScale style={styles.navigate} onPress={() => openDirections(slot.turf.lat, slot.turf.lng)}>
            <MaterialCommunityIcons name="navigation-variant" size={20} color={colors.onAccent} />
            <Text style={styles.navigateText}>Navigate</Text>
          </PressableScale>
          <ShareWhatsAppButton text={passText} label="Send to WhatsApp" />
          <PressableScale
            style={styles.stickerButton}
            onPress={() =>
              router.push({
                pathname: "/sticker",
                params: { kind: group === "past" ? "played" : "playing", bookingId: game.id },
              })
            }
          >
            <MaterialCommunityIcons name="star-four-points-outline" size={20} color={colors.accent} />
            <Text style={styles.stickerText}>{group === "past" ? "Share my game sticker" : "Make an \"I'm playing\" sticker"}</Text>
          </PressableScale>
        </Appear>
      ) : null}

      {/* Joined with the code: you can step out (your spot frees up for another friend). */}
      {!payer && !cancelled && group === "upcoming" ? (
        confirming ? (
          <Animated.View
            entering={FadeInDown.duration(240).easing(Easing.out(Easing.cubic))}
            style={styles.confirmBox}
          >
            <Text style={styles.confirmTitle}>Not playing after all?</Text>
            <Text style={styles.muted}>The game leaves your My games and the payer is told.</Text>
            <View style={styles.confirmButtons}>
              <View style={styles.flex1}>
                <PrimaryButton title="Stay in" variant="outline" onPress={() => setConfirming(false)} />
              </View>
              <View style={styles.flex1}>
                <PrimaryButton title="I'm not playing" onPress={handleLeave} loading={leaving} />
              </View>
            </View>
          </Animated.View>
        ) : (
          <Appear index={4}>
            <PressableScale style={styles.cancelLink} onPress={() => setConfirming(true)}>
              <MaterialCommunityIcons name="account-remove-outline" size={18} color={colors.danger} />
              <Text style={styles.cancelText}>I&apos;m not playing</Text>
            </PressableScale>
          </Appear>
        )
      ) : null}

      {/* Cancel (payer only): only while allowed; asks once before doing it. */}
      {payer && !cancelled && group === "upcoming" ? (
        allowed ? (
          confirming ? (
            <Animated.View
              entering={FadeInDown.duration(240).easing(Easing.out(Easing.cubic))}
              style={styles.confirmBox}
            >
              <Text style={styles.confirmTitle}>Cancel this booking?</Text>
              <Text style={styles.muted}>
                {slot.mode === "group" && game.role === "host"
                  ? `This cancels the whole game for everyone. You get ${amountText} back.`
                  : `You get ${amountText} back and your spots are freed.`}
              </Text>
              <View style={styles.confirmButtons}>
                <View style={styles.flex1}>
                  <PrimaryButton title="Keep it" variant="outline" onPress={() => setConfirming(false)} />
                </View>
                <View style={styles.flex1}>
                  <PrimaryButton title="Yes, cancel" onPress={handleCancel} loading={cancelling} />
                </View>
              </View>
            </Animated.View>
          ) : (
            <Appear index={4}>
              <PressableScale style={styles.cancelLink} onPress={() => setConfirming(true)}>
                <MaterialCommunityIcons name="close-circle-outline" size={18} color={colors.danger} />
                <Text style={styles.cancelText}>Cancel booking</Text>
              </PressableScale>
            </Appear>
          )
        ) : (
          <Text style={styles.note}>Cancelling closes 1 hour before the game.</Text>
        )
      ) : null}

      {error ? (
        <Animated.Text entering={FadeIn.duration(200)} style={styles.error}>
          {error}
        </Animated.Text>
      ) : null}
    </ScrollView>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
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
    gap: spacing.lg,
  },
  centre: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  friendTag: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "center",
    gap: spacing.xs,
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  friendTagText: {
    color: colors.onAccent,
    fontSize: fontSize.sm,
    fontWeight: "800",
  },
  ticket: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    borderTopLeftRadius: 0, // flush with the printer slot
    borderTopRightRadius: 0,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  ticketCancelled: {
    opacity: 0.85,
  },
  turf: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "900",
  },
  when: {
    color: colors.accent,
    fontSize: fontSize.md,
    fontWeight: "700",
  },
  address: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  tear: {
    borderTopColor: colors.border,
    borderTopWidth: 1.5,
    borderStyle: "dashed",
    marginVertical: spacing.sm,
  },
  codeLabel: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "800",
    letterSpacing: 1.5,
  },
  code: {
    color: colors.accent,
    fontSize: 34,
    fontWeight: "900",
    letterSpacing: 2,
  },
  codeCancelled: {
    color: colors.textMuted,
    textDecorationLine: "line-through",
  },
  muted: {
    color: colors.textMuted,
    fontSize: fontSize.md,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  rowValue: {
    flexShrink: 1,
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "700",
    textAlign: "right",
  },
  actions: {
    gap: spacing.md,
  },
  navigate: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: spacing.lg,
  },
  navigateText: {
    color: colors.onAccent,
    fontSize: fontSize.lg,
    fontWeight: "900",
  },
  stickerButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    borderColor: colors.accent,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingVertical: spacing.lg,
  },
  stickerText: {
    color: colors.accent,
    fontSize: fontSize.lg,
    fontWeight: "800",
  },
  cancelLink: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    paddingVertical: spacing.md,
  },
  cancelText: {
    color: colors.danger,
    fontSize: fontSize.md,
    fontWeight: "700",
  },
  confirmBox: {
    backgroundColor: colors.card,
    borderColor: colors.danger,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  confirmTitle: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "800",
  },
  confirmButtons: {
    flexDirection: "row",
    gap: spacing.md,
  },
  flex1: {
    flex: 1,
  },
  note: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    textAlign: "center",
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.md,
    textAlign: "center",
  },
});
