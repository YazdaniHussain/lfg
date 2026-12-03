import { Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";

import { Appear } from "@/components/appear";
import { BookingConfirmed } from "@/components/booking/booking-confirmed";
import { ModeChooser } from "@/components/booking/mode-chooser";
import { NeededMeter } from "@/components/booking/needed-meter";
import { PaymentProgress } from "@/components/booking/payment-progress";
import { PriceBreakdown } from "@/components/booking/price-breakdown";
import { SpotsStepper } from "@/components/booking/spots-stepper";
import { VisibilityChoice, type GroupPrivacy } from "@/components/booking/visibility-choice";
import { PrimaryButton } from "@/components/form/primary-button";
import { SegmentedControl } from "@/components/form/segmented-control";
import { RequirePlayer } from "@/components/require-player";
import { SportChips } from "@/components/sport-chips";
import { SPORT_LABELS } from "@/constants/sports";
import { genderRuleHint, genderRulesFor } from "@/constants/slot-options";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import {
  bookSlot,
  fetchSlotForBooking,
  setSlotLock,
  type Booking,
  type BookingMode,
  type GenderRule,
  type SlotForBooking,
} from "@/lib/booking";
import { useLiveSlots } from "@/lib/live-slots";
import { formatJoinPrice, formatRupees, individualPrice, MIN_PLAYERS_CUTOFF_MS, playersNeeded } from "@/lib/pricing";
import { joinShareText } from "@/lib/share";
import { withSport } from "@/lib/sport-rules";
import type { Sport } from "@/lib/turfs";
import { formatDay, formatTimeRange } from "@/lib/time";

export default function BookScreen() {
  // players: from "Find a game" (how many of you), to start the counters there.
  // sport: from "Find a game" (the sport you searched for).
  const { slotId, players, sport } = useLocalSearchParams<{ slotId: string; players?: string; sport?: string }>();
  return (
    <RequirePlayer action="book this slot">
      <BookSlot slotId={slotId} startPlayers={Number(players) || null} startSport={(sport as Sport) || null} />
    </RequirePlayer>
  );
}

type Phase = "form" | "paying" | "done";

const JOIN_PRICE_CHOICES = [0, 50, 100, 150]; // one tap instead of typing

function BookSlot({ slotId, startPlayers, startSport }: { slotId: string; startPlayers: number | null; startSport: Sport | null }) {
  const { profile } = useAuth();

  const [slot, setSlot] = useState<SlotForBooking | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [sportPick, setSportPick] = useState<Sport | null>(startSport); // which sport this hour is for
  const [mode, setMode] = useState<BookingMode | null>(null);
  const [spots, setSpots] = useState(startPlayers ?? 1); // individual: spots for me (+ friends)
  const [groupSize, setGroupSize] = useState(startPlayers ?? 6); // group: people coming with me
  const [privacy, setPrivacy] = useState<GroupPrivacy>("private");
  const [openSpots, setOpenSpots] = useState(2);
  const [joinPrice, setJoinPrice] = useState(0);
  const [genderRule, setGenderRule] = useState<GenderRule>("all");
  const [soloPrivacy, setSoloPrivacy] = useState<GroupPrivacy>("open"); // individual: lock it?

  const [phase, setPhase] = useState<Phase>("form");
  const [payError, setPayError] = useState<string | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);

  useEffect(() => {
    fetchSlotForBooking(slotId)
      .then(setSlot)
      .catch((e: Error) => setLoadError(e.message))
      .finally(() => setLoading(false));
  }, [slotId]);

  // Live: if someone else books this slot while you're choosing, the screen
  // switches to "already booked" straight away (only before you pay).
  useLiveSlots(`id=eq.${slotId}`, (updated) => {
    if (phase === "form") setSlot((old) => (old ? { ...old, ...updated } : old));
  });

  const header = (
    <Stack.Screen
      options={{
        title: phase === "done" ? "Booked" : "Book",
        headerBackVisible: phase !== "paying", // no going back mid-payment
        gestureEnabled: phase !== "paying",
      }}
    />
  );

  if (loading) {
    return <ActivityIndicator style={styles.centre} size="large" color={colors.accent} />;
  }
  if (loadError || !slot) {
    return <Message text={loadError ?? "This slot isn't available."} />;
  }

  // Fair booking rules (018): an individual game needs `needed` players to go
  // ahead or to be made private. Starting in under 3 hours = no time for others
  // to join, so you must book that many yourself.
  // 063: the chosen sport's own limit and price (the turf "as badminton sees it")
  const sport: Sport = sportPick && slot.turf.sports.includes(sportPick) ? sportPick : slot.turf.sports[0];
  const turf = withSport(slot.turf, sport);
  const needed = playersNeeded(turf);
  const startsSoon = new Date(slot.starts_at).getTime() - new Date().getTime() < MIN_PLAYERS_CUTOFF_MS;
  const minSpots = startsSoon ? needed : 1;
  const soloSpots = Math.max(spots, minSpots);
  const lockIt = mode === "individual" && soloPrivacy === "private" && soloSpots >= needed;
  // whole turf: your group + open spots fit the sport's limit
  const group = Math.min(groupSize, turf.max_players);
  const openMax = turf.max_players - group;
  const groupOpen = privacy === "open" && openMax > 0;
  const open = Math.max(1, Math.min(openSpots, openMax));

  const isOpen = (mode === "individual" && !lockIt) || (mode === "group" && groupOpen);
  const total = mode === "individual" ? individualPrice(turf, soloSpots) : mode === "group" ? turf.price_per_hour : 0;

  async function handlePay() {
    if (!slot || !mode) return;
    setPayError(null);
    setPhase("paying");
    // Razorpay payment; once it's confirmed, the server books it with the
    // same locked database function as before.
    try {
      const result = await bookSlot(
        {
          slotId: slot.id,
          mode,
          players: mode === "individual" ? soloSpots : group,
          genderRule: isOpen ? genderRule : "all",
          openSpots: mode === "group" && groupOpen ? open : 0,
          joinPrice: mode === "group" && groupOpen ? joinPrice : 0,
          sport,
        },
        slot.turf.name
      );
      // Private individual game: lock it right after booking. If that fails the
      // game simply stays open (you can still lock it from your pass).
      if (lockIt) await setSlotLock(slot.id, true).catch(() => undefined);
      setBooking(result);
      setPhase("done");
    } catch (e) {
      setPayError(e instanceof Error ? e.message : "Booking failed. Please try again.");
      setPhase("form");
    }
  }

  if (phase === "paying") {
    return (
      <>
        {header}
        <PaymentProgress amount={total} />
      </>
    );
  }

  if (phase === "done" && booking && mode) {
    // Room for others? Offer a WhatsApp invite.
    const left = mode === "individual" ? (lockIt ? 0 : turf.max_players - soloSpots) : groupOpen ? open : 0;
    const pricePerSpot = mode === "individual" ? turf.price_per_person : joinPrice;
    const shareText =
      isOpen && left > 0
        ? joinShareText({
            slotId: slot.id,
            spotsLeft: left,
            sports: [sport],
            turfName: slot.turf.name,
            startsAt: slot.starts_at,
            pricePerSpot,
          })
        : null;
    const summary =
      mode === "individual"
        ? `${soloSpots} ${soloSpots === 1 ? "spot" : "spots"}${lockIt ? " · Private" : ""}`
        : `Whole turf · ${group} players · ${groupOpen ? `+${open} open (${formatJoinPrice(joinPrice)})` : "Private"}`;
    return (
      <>
        {header}
        <BookingConfirmed booking={booking} slot={slot} summary={summary} shareText={shareText} />
      </>
    );
  }

  // Quick checks for a nicer message; the database checks again when booking.
  if (slot.closed && slot.mode === null) {
    return <Message text="The turf is closed at this time. Please pick another slot." />;
  }
  if (slot.mode !== null) {
    return <Message text="Someone has already booked this slot." />;
  }
  if (new Date(slot.starts_at) <= new Date()) {
    return <Message text="This slot has already started." />;
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {header}

      <Appear index={0} style={styles.slotCard}>
        <Text style={styles.turfName}>{slot.turf.name}</Text>
        <Text style={styles.when}>
          {formatDay(slot.starts_at)} · {formatTimeRange(slot.starts_at, slot.ends_at)}
        </Text>
      </Appear>

      {/* 063: the sport for this hour (only asked when the turf has more than one) */}
      {slot.turf.sports.length > 1 ? (
        <Appear index={1} style={styles.section}>
          <Text style={styles.heading}>Which sport?</Text>
          <SportChips slide options={slot.turf.sports} selected={[sport]} onPress={(s) => s !== "all" && setSportPick(s)} />
        </Appear>
      ) : null}
      <Text style={styles.limit}>
        {SPORT_LABELS[sport]} here: up to {turf.max_players} players at once · {formatRupees(turf.price_per_person)}/person
      </Text>

      <Appear index={1} style={styles.section}>
        <Text style={styles.heading}>How do you want to play?</Text>
        <ModeChooser key={sport} turf={turf} value={mode} onChange={setMode} />
      </Appear>

      {/* key={mode}: switching mode swaps the form below with a fresh fade-in. */}
      {mode === "individual" ? (
        <Appear key="individual" index={0} style={styles.section}>
          <Text style={styles.heading}>How many spots?</Text>
          {startsSoon ? (
            <Text style={styles.soonNote}>
              Starts in under 3 hours, so there&apos;s no time for others to join: book at least {needed} spots, or the whole turf.
            </Text>
          ) : null}
          <SpotsStepper value={soloSpots} min={minSpots} max={turf.max_players} onChange={setSpots} />
          <NeededMeter count={soloSpots} needed={needed} startsAt={slot.starts_at} />

          {/* Lock it: only with the players needed (then it has paid at least the whole-turf price). */}
          <SegmentedControl
            label="Others can join?"
            options={[
              { value: "open", label: "Open to others" },
              { value: "private", label: "Private (lock)", disabled: soloSpots < needed },
            ]}
            value={lockIt ? "private" : "open"}
            onChange={setSoloPrivacy}
            hint={
              soloSpots < needed
                ? `Private needs ${needed} players: ${needed} x ${formatRupees(turf.price_per_person)} = ${formatRupees(needed * turf.price_per_person)}, at least the whole-turf price. Fewer people? Pick Whole turf.`
                : lockIt
                  ? "Nobody else can join. You can reopen it from your pass."
                  : null
            }
          />

          <PriceBreakdown
            total={total}
            formula={`${soloSpots} x ${formatRupees(turf.price_per_person)}`}
            note={lockIt ? "Private: just your group." : `Others can book the other ${turf.max_players - soloSpots} spots.`}
          />
        </Appear>
      ) : null}

      {mode === "group" ? (
        <Appear key="group" index={0} style={styles.section}>
          <Text style={styles.heading}>Players in your group</Text>
          <SpotsStepper value={group} min={1} max={turf.max_players} onChange={setGroupSize} caption="players coming" />
          <VisibilityChoice value={privacy} onChange={setPrivacy} />
          {privacy === "open" && openMax === 0 ? (
            <Text style={styles.soonNote}>Your group fills all {turf.max_players} places, so there&apos;s no room for others.</Text>
          ) : null}

          {groupOpen ? (
            <Appear index={0} style={styles.section}>
              <SpotsStepper value={open} min={1} max={openMax} onChange={setOpenSpots} caption="spots open to others" />
              <SegmentedControl
                label="Each joiner pays"
                options={JOIN_PRICE_CHOICES.map((p) => ({
                  value: String(p),
                  label: p === 0 ? "Free" : formatRupees(p),
                }))}
                value={String(joinPrice)}
                onChange={(v) => setJoinPrice(Number(v))}
              />
            </Appear>
          ) : null}

          <PriceBreakdown
            total={total}
            formula="Whole turf · 1 hour"
            note={`Up to ${turf.max_players} players for ${SPORT_LABELS[sport].toLowerCase()}.`}
          />
        </Appear>
      ) : null}

      {/* Who can join: only when others can join. All three always shown. */}
      {isOpen ? (
        <Appear index={1}>
          <SegmentedControl
            label="Who can join"
            options={genderRulesFor(profile?.gender)}
            value={genderRule}
            onChange={setGenderRule}
            hint={genderRuleHint(profile?.gender)}
          />
        </Appear>
      ) : null}

      {payError ? (
        <Appear index={0} style={styles.errorBox}>
          <Text style={styles.errorText}>{payError}</Text>
        </Appear>
      ) : null}

      {mode ? (
        <Appear index={2}>
          <PrimaryButton title={`Pay ${formatRupees(total)} & book`} onPress={handlePay} />
          <Text style={styles.policy}>Free cancellation until 6 hours before the game. After that, a 15% fee.</Text>
        </Appear>
      ) : null}
    </ScrollView>
  );
}

function Message({ text }: { text: string }) {
  return (
    <View style={styles.centre}>
      <Text style={styles.messageText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  limit: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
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
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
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
    marginTop: spacing.sm,
  },
  soonNote: {
    color: colors.accent,
    fontSize: fontSize.sm,
    fontWeight: "700",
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
});
