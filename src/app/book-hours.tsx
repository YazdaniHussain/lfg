import { Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";

import { Appear } from "@/components/appear";
import { BookingConfirmed } from "@/components/booking/booking-confirmed";
import { PaymentProgress } from "@/components/booking/payment-progress";
import { PriceBreakdown } from "@/components/booking/price-breakdown";
import { SpotsStepper } from "@/components/booking/spots-stepper";
import { VisibilityChoice, type GroupPrivacy } from "@/components/booking/visibility-choice";
import { PrimaryButton } from "@/components/form/primary-button";
import { SegmentedControl } from "@/components/form/segmented-control";
import { RequirePlayer } from "@/components/require-player";
import { genderRuleHint, genderRulesFor } from "@/constants/slot-options";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { bookSlots, fetchSlotForBooking, type Booking, type GenderRule, type SlotForBooking } from "@/lib/booking";
import { formatJoinPrice, formatRupees } from "@/lib/pricing";
import { joinShareText } from "@/lib/share";
import { withSport } from "@/lib/sport-rules";
import { formatDay, formatTimeRange } from "@/lib/time";
import type { Sport } from "@/lib/turfs";
import { SPORT_LABELS } from "@/constants/sports";

const JOIN_PRICE_CHOICES = [0, 50, 100, 150];

export default function BookHoursScreen() {
  // slots: the hours' ids from "Find a game"; players: how many of you.
  // sport: the sport searched for (063: its own player limit applies).
  const { slots, players, sport } = useLocalSearchParams<{ slots: string; players?: string; sport?: string }>();
  return (
    <RequirePlayer action="book these hours">
      <BookHours idsText={slots ?? ""} startPlayers={Number(players) || 6} startSport={(sport as Sport) || null} />
    </RequirePlayer>
  );
}

// The whole turf for 2-3 hours in a row. Booked in one go (all hours or none),
// one booking code per hour.
// idsText: "id1,id2" (one text value, so the effect below re-runs only if it changes).
function BookHours({ idsText, startPlayers, startSport }: { idsText: string; startPlayers: number; startSport: Sport | null }) {
  const { profile } = useAuth();
  const [hours, setHours] = useState<SlotForBooking[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [groupSize, setGroupSize] = useState(startPlayers);
  const [privacy, setPrivacy] = useState<GroupPrivacy>("private");
  const [openSpots, setOpenSpots] = useState(2);
  const [joinPrice, setJoinPrice] = useState(0);
  const [genderRule, setGenderRule] = useState<GenderRule>("all");

  const [phase, setPhase] = useState<"form" | "paying" | "done">("form");
  const [payError, setPayError] = useState<string | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);

  useEffect(() => {
    const ids = idsText.split(",").filter(Boolean);
    Promise.all(ids.map((id) => fetchSlotForBooking(id)))
      .then((rows) => {
        const found = rows.filter((r): r is SlotForBooking => r !== null);
        if (found.length === 0 || found.length !== ids.length) throw new Error("One of these hours isn't available any more.");
        setHours(found.sort((a, b) => a.starts_at.localeCompare(b.starts_at)));
      })
      .catch((e: Error) => setLoadError(e.message));
  }, [idsText]);

  if (loadError) return <Message text={loadError} />;
  if (!hours) return <ActivityIndicator style={styles.centre} size="large" color={colors.accent} />;

  const first = hours[0];
  const last = hours[hours.length - 1];
  const sport: Sport = startSport && first.turf.sports.includes(startSport) ? startSport : first.turf.sports[0];
  const turf = withSport(first.turf, sport); // this sport's player limit
  const total = turf.price_per_hour * hours.length;
  // your group + open spots fit the sport's limit
  const group = Math.min(groupSize, turf.max_players);
  const openMax = turf.max_players - group;
  const isOpen = privacy === "open" && openMax > 0;
  const open = Math.max(1, Math.min(openSpots, openMax));
  // One "slot" spanning all the hours, for the confirmation ticket.
  const span: SlotForBooking = { ...first, ends_at: last.ends_at };

  if (hours.some((h) => h.mode !== null || h.closed || h.tournament_id)) {
    return <Message text="Someone just booked one of these hours. Go back and pick another time." />;
  }

  async function pay() {
    setPayError(null);
    setPhase("paying");
    try {
      const made = await bookSlots(
        {
          slotIds: hours!.map((h) => h.id),
          players: group,
          genderRule: isOpen ? genderRule : "all",
          openSpots: isOpen ? open : 0,
          joinPrice: isOpen ? joinPrice : 0,
          sport,
        },
        `${turf.name} · ${hours!.length} hours`
      );
      setBookings(made);
      setPhase("done");
    } catch (e) {
      setPayError(e instanceof Error ? e.message : "Booking failed. Please try again.");
      setPhase("form");
    }
  }

  const header = (
    <Stack.Screen
      options={{
        title: phase === "done" ? "Booked" : "Book hours",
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

  if (phase === "done" && bookings.length > 0) {
    const shareText = isOpen
      ? joinShareText({
          slotId: first.id,
          spotsLeft: open,
          sports: [sport],
          turfName: turf.name,
          startsAt: first.starts_at,
          pricePerSpot: joinPrice,
        })
      : null;
    return (
      <>
        {header}
        <BookingConfirmed
          booking={bookings[0]}
          slot={span}
          summary={`Whole turf · ${hours.length} hours · ${group} players · codes ${bookings.map((b) => b.code).join(", ")}`}
          shareText={shareText}
        />
      </>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {header}

      <Appear index={0} style={styles.slotCard}>
        <Text style={styles.turfName}>{turf.name}</Text>
        <Text style={styles.when}>
          {formatDay(first.starts_at)} · {formatTimeRange(first.starts_at, last.ends_at)}
        </Text>
        <Text style={styles.muted}>
          {hours.length} hours · the whole turf for your group. Each hour gets its own pass, so you can cancel one separately.
        </Text>
      </Appear>

      <Appear index={1} style={styles.section}>
        <Text style={styles.heading}>Players in your group</Text>
        <Text style={styles.muted}>
          {SPORT_LABELS[sport]}: up to {turf.max_players} players at once here.
        </Text>
        <SpotsStepper value={group} min={1} max={turf.max_players} onChange={setGroupSize} caption="players coming" />
        <VisibilityChoice value={privacy} onChange={setPrivacy} />
        {privacy === "open" && openMax === 0 ? (
          <Text style={styles.muted}>Your group fills all {turf.max_players} places, so there&apos;s no room for others.</Text>
        ) : null}
        {isOpen ? (
          <Appear index={0} style={styles.section}>
            <SpotsStepper value={open} min={1} max={openMax} onChange={setOpenSpots} caption="spots open to others (each hour)" />
            <SegmentedControl
              label="Each joiner pays (per hour)"
              options={JOIN_PRICE_CHOICES.map((p) => ({ value: String(p), label: p === 0 ? "Free" : formatRupees(p) }))}
              value={String(joinPrice)}
              onChange={(v) => setJoinPrice(Number(v))}
            />
            <SegmentedControl
              label="Who can join"
              options={genderRulesFor(profile?.gender)}
              value={genderRule}
              onChange={setGenderRule}
              hint={genderRuleHint(profile?.gender)}
            />
          </Appear>
        ) : null}
        <PriceBreakdown
          total={total}
          formula={`${hours.length} hours × ${formatRupees(turf.price_per_hour)}`}
          note={isOpen ? `Others join per hour: ${formatJoinPrice(joinPrice)}.` : "Bring as many people as you like."}
        />
      </Appear>

      {payError ? (
        <Appear index={0} style={styles.errorBox}>
          <Text style={styles.errorText}>{payError}</Text>
        </Appear>
      ) : null}

      <Appear index={2}>
        <PrimaryButton title={`Pay ${formatRupees(total)} & book ${hours.length} hours`} onPress={pay} />
        <Text style={styles.policy}>Free cancellation until 6 hours before each hour. After that, a 15% fee.</Text>
      </Appear>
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
  muted: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  section: {
    gap: spacing.md,
  },
  heading: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "800",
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
  policy: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    textAlign: "center",
    marginTop: spacing.sm,
  },
  messageText: {
    color: colors.textMuted,
    fontSize: fontSize.lg,
    textAlign: "center",
  },
});
