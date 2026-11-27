import { router } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { Appear } from "@/components/appear";
import { SuccessBurst } from "@/components/booking/success-burst";
import { PrimaryButton } from "@/components/form/primary-button";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import type { Booking, SlotForBooking, Visibility } from "@/lib/booking";
import { formatRupees } from "@/lib/pricing";
import { formatDay, formatTimeRange } from "@/lib/time";

type Props = {
  booking: Booking;
  slot: SlotForBooking;
  visibility: Visibility;
};

export function BookingConfirmed({ booking, slot, visibility }: Props) {
  // The host booked spots 1..N (book_slot numbers them from 1).
  const spotsText = booking.spots === 1 ? "Your spot: 1" : `Your spots: 1-${booking.spots}`;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <SuccessBurst />

      <Appear index={2}>
        <Text style={styles.title}>You&apos;re booked!</Text>
      </Appear>

      <Appear index={3} style={styles.card}>
        <Text style={styles.turf}>{slot.turf.name}</Text>
        <Text style={styles.when}>
          {formatDay(slot.starts_at)} · {formatTimeRange(slot.starts_at, slot.ends_at)}
        </Text>
        <Text style={styles.spots}>{spotsText}</Text>
        {booking.spots > 1 ? (
          <Text style={styles.muted}>
            You play in spot 1. Spots 2-{booking.spots} are for your group; you&apos;ll be able to
            add friends by username.
          </Text>
        ) : null}
        <View style={styles.divider} />
        <Row label="Paid" value={formatRupees(booking.amount)} />
        <Row
          label="Slot"
          value={visibility === "open" ? "OPEN: others can join" : "LOCKED: just your group"}
        />
      </Appear>

      <Appear index={4}>
        <PrimaryButton title="Done" onPress={() => router.back()} />
      </Appear>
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
    alignItems: "stretch",
    padding: spacing.xl,
    gap: spacing.lg,
  },
  title: {
    color: colors.text,
    fontSize: 36,
    fontWeight: "900",
    textAlign: "center",
    marginTop: -spacing.xl, // tuck under the burst's empty space
  },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  turf: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "800",
  },
  when: {
    color: colors.textMuted,
    fontSize: fontSize.md,
  },
  spots: {
    color: colors.accent,
    fontSize: fontSize.xxl,
    fontWeight: "900",
    marginTop: spacing.sm,
  },
  muted: {
    color: colors.textMuted,
    fontSize: fontSize.md,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginVertical: spacing.sm,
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
});
