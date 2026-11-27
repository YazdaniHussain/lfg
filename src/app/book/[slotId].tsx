import { Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";

import { Appear } from "@/components/appear";
import { BookingConfirmed } from "@/components/booking/booking-confirmed";
import { FAKE_PAYMENT_MS, PaymentProgress } from "@/components/booking/payment-progress";
import { PriceBreakdown } from "@/components/booking/price-breakdown";
import { SpotsStepper } from "@/components/booking/spots-stepper";
import { VisibilityChoice } from "@/components/booking/visibility-choice";
import { ChoiceButtons } from "@/components/form/choice-buttons";
import { PrimaryButton } from "@/components/form/primary-button";
import { RequirePlayer } from "@/components/require-player";
import { genderRulesFor, SLOT_SKILL_OPTIONS } from "@/constants/slot-options";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import {
  bookSlot,
  fetchSlotForBooking,
  type Booking,
  type GenderRule,
  type SlotForBooking,
  type Visibility,
} from "@/lib/booking";
import { capacity, formatRupees, priceForSpots } from "@/lib/pricing";
import type { SkillLevel } from "@/lib/slots";
import { formatDay, formatTimeRange } from "@/lib/time";

export default function BookScreen() {
  const { slotId } = useLocalSearchParams<{ slotId: string }>();
  return (
    <RequirePlayer action="book this slot">
      <BookSlot slotId={slotId} />
    </RequirePlayer>
  );
}

type Phase = "form" | "paying" | "done";

function BookSlot({ slotId }: { slotId: string }) {
  const { profile } = useAuth();

  const [slot, setSlot] = useState<SlotForBooking | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [spots, setSpots] = useState(1);
  const [visibility, setVisibility] = useState<Visibility>("open");
  const [genderRule, setGenderRule] = useState<GenderRule>("all");
  const [skillLevel, setSkillLevel] = useState<SkillLevel>("any");

  const [phase, setPhase] = useState<Phase>("form");
  const [payError, setPayError] = useState<string | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);

  useEffect(() => {
    fetchSlotForBooking(slotId)
      .then(setSlot)
      .catch((e: Error) => setLoadError(e.message))
      .finally(() => setLoading(false));
  }, [slotId]);

  async function handlePay() {
    if (!slot) return;
    setPayError(null);
    setPhase("paying");
    // Simulated payment: wait 1 second, then book. Booking and paying are one
    // action, so an unpaid booking can never hold spots.
    await new Promise((resolve) => setTimeout(resolve, FAKE_PAYMENT_MS));
    try {
      const result = await bookSlot({ slotId: slot.id, spots, visibility, genderRule, skillLevel });
      setBooking(result);
      setPhase("done");
    } catch (e) {
      setPayError(e instanceof Error ? e.message : "Booking failed. Please try again.");
      setPhase("form");
    }
  }

  // No going back while a payment is in progress.
  const header = (
    <Stack.Screen
      options={{
        title: phase === "done" ? "Booked" : "Book",
        headerBackVisible: phase !== "paying",
        gestureEnabled: phase !== "paying",
      }}
    />
  );

  if (loading) {
    return <ActivityIndicator style={styles.centre} size="large" color={colors.accent} />;
  }
  if (loadError || !slot) {
    return <Message text={loadError ?? "This slot doesn't exist."} />;
  }
  if (phase === "paying") {
    return (
      <>
        {header}
        <PaymentProgress amount={priceForSpots(slot.turf, spots).total} />
      </>
    );
  }
  if (phase === "done" && booking) {
    return (
      <>
        {header}
        <BookingConfirmed booking={booking} slot={slot} visibility={visibility} />
      </>
    );
  }
  // Quick checks for a nicer message; the database checks again when booking.
  if (slot.host_id || slot.booked_count > 0) {
    return <Message text="Someone has already booked this slot." />;
  }
  if (new Date(slot.starts_at) <= new Date()) {
    return <Message text="This slot has already started." />;
  }

  const cap = capacity(slot.turf);
  const total = priceForSpots(slot.turf, spots).total;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {header}

      <Appear index={0} style={styles.slotCard}>
        <Text style={styles.turfName}>{slot.turf.name}</Text>
        <Text style={styles.when}>
          {formatDay(slot.starts_at)} · {formatTimeRange(slot.starts_at, slot.ends_at)}
        </Text>
      </Appear>

      <Appear index={1} style={styles.section}>
        <Text style={styles.heading}>How many spots?</Text>
        <SpotsStepper value={spots} min={1} max={cap} onChange={setSpots} />
      </Appear>

      <Appear index={2}>
        <PriceBreakdown turf={slot.turf} spots={spots} />
      </Appear>

      <Appear index={3} style={styles.section}>
        <Text style={styles.heading}>Who else can play?</Text>
        <VisibilityChoice value={visibility} onChange={setVisibility} openSpots={cap - spots} />
      </Appear>

      {/* Only for OPEN slots. Appear plays when this block shows up. */}
      {visibility === "open" ? (
        <Appear index={0} style={styles.section}>
          <ChoiceButtons
            label="Who can join"
            options={genderRulesFor(profile?.gender)}
            value={genderRule}
            onChange={setGenderRule}
          />
          <ChoiceButtons
            label="Skill level"
            options={SLOT_SKILL_OPTIONS}
            value={skillLevel}
            onChange={setSkillLevel}
          />
        </Appear>
      ) : null}

      {payError ? (
        <Appear index={0} style={styles.errorBox}>
          <Text style={styles.errorText}>{payError}</Text>
        </Appear>
      ) : null}

      <Appear index={4}>
        <PrimaryButton title={`Pay ${formatRupees(total)} & book`} onPress={handlePay} />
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
  section: {
    gap: spacing.md,
  },
  heading: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "800",
  },
  errorBox: {
    backgroundColor: "#2A1212",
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
