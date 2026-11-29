import { router } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { Appear } from "@/components/appear";
import { PrintReveal } from "@/components/booking/print-reveal";
import { SuccessBurst } from "@/components/booking/success-burst";
import { PrimaryButton } from "@/components/form/primary-button";
import { ShareInLfgButton } from "@/components/chat/chat-buttons";
import { ShareWhatsAppButton } from "@/components/share-whatsapp-button";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import type { Booking, SlotForBooking } from "@/lib/booking";
import { formatRupees } from "@/lib/pricing";
import { formatDay, formatTimeRange } from "@/lib/time";

type Props = {
  booking: Booking;
  slot: SlotForBooking;
  summary: string; // e.g. "Whole turf · Private · 8 players" or "3 spots"
  shareText?: string | null; // when set, show "Invite players on WhatsApp"
};

// Like a movie ticket: one booking code for everyone in the booking.
export function BookingConfirmed({ booking, slot, summary, shareText }: Props) {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <SuccessBurst />

      <Appear index={2}>
        <Text style={styles.title}>{booking.role === "host" ? "You're booked!" : "You're in!"}</Text>
      </Appear>

      {/* The ticket "prints" out of a lime slot. */}
      <PrintReveal>
        <View style={styles.ticket}>
          <Text style={styles.turf}>{slot.turf.name}</Text>
          <Text style={styles.when}>
            {formatDay(slot.starts_at)} · {formatTimeRange(slot.starts_at, slot.ends_at)}
          </Text>

          {/* Dashed line, like the tear-off part of a ticket. */}
          <View style={styles.tear} />

          <Text style={styles.codeLabel}>BOOKING CODE</Text>
          <Text style={styles.code} selectable>
            {booking.code}
          </Text>
          <Text style={styles.muted}>Show this at the turf. It works for everyone in this booking.</Text>

          <View style={styles.tear} />

          <Row label="Booking" value={summary} />
          <Row label="Paid" value={booking.amount === 0 ? "Free" : formatRupees(booking.amount)} />
        </View>
      </PrintReveal>

      {booking.spots > 1 ? (
        <Appear index={3}>
          <ShareInLfgButton code={booking.code} label={`Share pass with your ${booking.spots - 1} ${booking.spots === 2 ? "friend" : "friends"} in LFG`} />
        </Appear>
      ) : null}

      {shareText ? (
        <Appear index={4}>
          <ShareWhatsAppButton text={shareText} label="Invite players on WhatsApp" />
        </Appear>
      ) : null}

      <Appear index={5}>
        <PrimaryButton
          title="Done"
          variant={shareText ? "outline" : "solid"}
          onPress={() => router.back()}
        />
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
  ticket: {
    backgroundColor: colors.card,
    borderTopLeftRadius: 0, // flush with the printer slot
    borderTopRightRadius: 0,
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
});
