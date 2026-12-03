import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";

import { Appear } from "@/components/appear";
import { BookingConfirmed } from "@/components/booking/booking-confirmed";
import { NeededMeter } from "@/components/booking/needed-meter";
import { PaymentProgress } from "@/components/booking/payment-progress";
import { PriceBreakdown } from "@/components/booking/price-breakdown";
import { SpotsStepper } from "@/components/booking/spots-stepper";
import { PrimaryButton } from "@/components/form/primary-button";
import { LiveSpotsLeft } from "@/components/live-spots-left";
import { RequirePlayer } from "@/components/require-player";
import { ShareWhatsAppButton } from "@/components/share-whatsapp-button";
import { WhosPlaying } from "@/components/whos-playing";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { fetchSlotForBooking, hasMyBooking, joinSlot, type Booking, type SlotForBooking } from "@/lib/booking";
import { useLiveSlots } from "@/lib/live-slots";
import { formatJoinPrice, formatRupees, playersNeeded } from "@/lib/pricing";
import { withSport } from "@/lib/sport-rules";
import { SPORT_LABELS } from "@/constants/sports";
import { joinShareText } from "@/lib/share";
import { GENDER_RULE_LABELS } from "@/lib/slots";
import { formatDay, formatTimeRange } from "@/lib/time";

export default function JoinScreen() {
  // players: from "Find a game" (how many of you), to start the counter there.
  const { slotId, players } = useLocalSearchParams<{ slotId: string; players?: string }>();
  return (
    <RequirePlayer action="join this game">
      <JoinGame slotId={slotId} startPlayers={Number(players) || null} />
    </RequirePlayer>
  );
}

type Phase = "form" | "paying" | "done";

function JoinGame({ slotId, startPlayers }: { slotId: string; startPlayers: number | null }) {
  const [slot, setSlot] = useState<SlotForBooking | null>(null);
  const [alreadyIn, setAlreadyIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [spots, setSpots] = useState(startPlayers ?? 1);
  const [phase, setPhase] = useState<Phase>("form");
  const [payError, setPayError] = useState<string | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);

  useEffect(() => {
    Promise.all([fetchSlotForBooking(slotId), hasMyBooking(slotId)])
      .then(([row, mine]) => {
        setSlot(row);
        setAlreadyIn(mine);
      })
      .catch((e: Error) => setLoadError(e.message))
      .finally(() => setLoading(false));
  }, [slotId]);

  // Live: spots-left changes the moment anyone joins or cancels.
  useLiveSlots(`id=eq.${slotId}`, (updated) => {
    setSlot((old) => (old ? { ...old, ...updated } : old));
  });

  if (loading) {
    return <ActivityIndicator style={styles.centre} size="large" color={colors.accent} />;
  }
  // null also when the gender rule hides this slot from you (database policy).
  if (loadError || !slot) {
    return <Message text={loadError ?? "This game isn't available."} />;
  }

  const capacity = slot.capacity ?? slot.booked_count;
  const spotsLeft = Math.max(0, capacity - slot.booked_count);
  // If people join while you're choosing, never ask for more than what's left.
  const chosenSpots = Math.max(1, Math.min(spots, spotsLeft));
  const price = slot.join_price ?? 0; // per spot; 0 = free (group host's choice)
  const total = chosenSpots * price;
  const isGroup = slot.mode === "group";

  const shareText = (left: number) =>
    joinShareText({
      slotId: slot.id,
      spotsLeft: left,
      sports: slot.sport ? [slot.sport] : slot.turf.sports,
      turfName: slot.turf.name,
      startsAt: slot.starts_at,
      pricePerSpot: price,
    });

  async function handlePay() {
    setPayError(null);
    setPhase("paying");
    // Simulated payment (skipped wait when free), then the locked database function.
    try {
      const result = await joinSlot(slotId, chosenSpots, slot?.turf.name);
      const fresh = await fetchSlotForBooking(slotId); // exact count, for the share message
      if (fresh) setSlot(fresh);
      setBooking(result);
      setPhase("done");
    } catch (e) {
      setPayError(e instanceof Error ? e.message : "Couldn't join. Please try again.");
      setPhase("form");
    }
  }

  const header = (
    <Stack.Screen
      options={{
        title: phase === "done" ? "Joined" : "Join game",
        headerBackVisible: phase !== "paying",
        gestureEnabled: phase !== "paying",
      }}
    />
  );

  if (phase === "paying") {
    return (
      <>
        {header}
        <PaymentProgress amount={total} />
      </>
    );
  }
  if (phase === "done" && booking) {
    return (
      <>
        {header}
        <BookingConfirmed
          booking={booking}
          slot={slot}
          summary={`${booking.spots} ${booking.spots === 1 ? "spot" : "spots"}${isGroup ? " in a group game" : ""}`}
          shareText={spotsLeft > 0 ? shareText(spotsLeft) : null}
        />
      </>
    );
  }

  // Friendly messages; the database re-checks all of these when you pay.
  if (alreadyIn) {
    return (
      <Message text="You're in this game. Your booking code is on your pass in My games.">
        <PrimaryButton title="Open My games" onPress={() => router.push("/games")} />
        {slot.visibility === "open" && spotsLeft > 0 ? <ShareWhatsAppButton text={shareText(spotsLeft)} /> : null}
      </Message>
    );
  }
  if (slot.mode === null) {
    return (
      <Message text="Nobody has booked this slot yet.">
        <PrimaryButton title="Book it" onPress={() => router.replace({ pathname: "/book/[slotId]", params: { slotId } })} />
      </Message>
    );
  }
  if (slot.visibility === "locked") {
    return <Message text={`${isGroup ? "Private group booking" : "Private game"}: ${slot.booked_count} playing. Nobody else can join.`} />;
  }
  if (new Date(slot.starts_at) <= new Date()) {
    return <Message text="This game has already started." />;
  }
  if (spotsLeft === 0) {
    return <Message text={`Sorry, this game is full: ${slot.booked_count} playing.`} />;
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {header}

      <Appear index={0} style={styles.slotCard}>
        <Text style={styles.turfName}>{slot.turf.name}</Text>
        {slot.sport ? (
          <Text style={styles.when}>
            {SPORT_LABELS[slot.sport]} · up to {withSport(slot.turf, slot.sport).max_players} players
          </Text>
        ) : null}
        <Text style={styles.when}>
          {formatDay(slot.starts_at)} · {formatTimeRange(slot.starts_at, slot.ends_at)}
        </Text>
      </Appear>

      <Appear index={1}>
        <LiveSpotsLeft
          spotsLeft={spotsLeft}
          cap={capacity}
          tags={[isGroup ? "Group game" : "Individual spots", formatJoinPrice(price), GENDER_RULE_LABELS[slot.gender_rule]]}
        />
      </Appear>

      <Appear index={2}>
        <WhosPlaying slotId={slot.id} />
      </Appear>

      <Appear index={2} style={styles.section}>
        <Text style={styles.heading}>How many spots?</Text>
        <SpotsStepper value={chosenSpots} min={1} max={spotsLeft} onChange={setSpots} />
        {/* Individual games: how close it is to going ahead, counting the spots you're adding. */}
        {!isGroup ? (
          <NeededMeter
            count={slot.booked_count + chosenSpots}
            needed={playersNeeded(withSport(slot.turf, slot.sport))}
            startsAt={slot.starts_at}
          />
        ) : null}
      </Appear>

      <Appear index={3}>
        <PriceBreakdown
          total={total}
          formula={price > 0 ? `${chosenSpots} x ${formatRupees(price)}` : "The host made this game free to join"}
        />
      </Appear>

      {payError ? (
        <Appear index={0} style={styles.errorBox}>
          <Text style={styles.errorText}>{payError}</Text>
        </Appear>
      ) : null}

      <Appear index={4} style={styles.section}>
        <PrimaryButton title={total > 0 ? `Pay ${formatRupees(total)} & join` : "Join for free"} onPress={handlePay} />
        {total > 0 ? <Text style={styles.policy}>Free cancellation until 6 hours before the game. After that, a 15% fee.</Text> : null}
        <ShareWhatsAppButton text={shareText(spotsLeft)} label="Share this game" />
      </Appear>
    </ScrollView>
  );
}

function Message({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <View style={styles.centre}>
      <Text style={styles.messageText}>{text}</Text>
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
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.xl,
  },
  centre: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: "stretch",
    justifyContent: "center",
    padding: spacing.xl,
    gap: spacing.lg,
  },
  slotCard: {
    gap: spacing.xs,
  },
  turfName: {
    color: colors.text,
    fontSize: fontSize.xxl,
    fontWeight: "900",
  },
  when: {
    color: colors.accent,
    fontSize: fontSize.lg,
    fontWeight: "700",
  },
  section: {
    gap: spacing.md,
  },
  heading: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "800",
  },
  policy: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    textAlign: "center",
  },
  errorBox: {
    backgroundColor: colors.dangerSurface,
    borderColor: colors.danger,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  errorText: {
    color: colors.danger,
    fontSize: fontSize.md,
    fontWeight: "600",
  },
  messageText: {
    color: colors.textMuted,
    fontSize: fontSize.lg,
    textAlign: "center",
  },
  messageActions: {
    gap: spacing.md,
  },
});
