import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { markArrived, markNoShow, type SlotBookings, type TurfBookingRow } from "@/lib/games";
import { formatRupees } from "@/lib/pricing";
import { formatTimeRange } from "@/lib/time";

type Props = {
  slot: SlotBookings;
  ended: boolean; // game over: show No-show instead of Arrived
  onChanged: (bookingId: string, changes: Partial<TurfBookingRow>) => void;
};

// One slot in the owner's Bookings tab: who booked, the codes, Arrived / No-show.
export function SlotBookingsCard({ slot, ended, onChanged }: Props) {
  const modeLabel =
    slot.mode === "group"
      ? `Whole turf · ${slot.visibility === "open" ? "Open" : "Private"}`
      : "Individual spots";

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View>
          <Text style={styles.time}>{formatTimeRange(slot.startsAt, slot.endsAt)}</Text>
          <Text style={styles.meta}>
            {modeLabel} · {slot.bookedCount}
            {slot.capacity ? `/${slot.capacity}` : ""} players
          </Text>
        </View>
        <Text style={styles.total}>{formatRupees(slot.total)}</Text>
      </View>

      {slot.bookings.map((b) => (
        <BookingRow key={b.booking_id} row={b} ended={ended} onChanged={onChanged} />
      ))}
    </View>
  );
}

function BookingRow({
  row,
  ended,
  onChanged,
}: {
  row: TurfBookingRow;
  ended: boolean;
  onChanged: Props["onChanged"];
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: "arrived" | "no_show") {
    setBusy(true);
    setError(null);
    try {
      if (action === "arrived") {
        const at = await markArrived(row.booking_id);
        onChanged(row.booking_id, { arrived_at: at });
      } else {
        await markNoShow(row.booking_id);
        onChanged(row.booking_id, { no_show: true });
      }
    } catch (e) {
      // e.g. "Already arrived at 6:58 PM": a forwarded copy of the code.
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const arrivedTime = row.arrived_at
    ? new Date(row.arrived_at).toLocaleTimeString("en-IN", {
        hour: "numeric",
        minute: "2-digit",
        timeZone: "Asia/Kolkata",
      })
    : null;

  return (
    <View style={styles.row}>
      <View style={styles.rowText}>
        <Text style={styles.code}>{row.code}</Text>
        <Text style={styles.who} numberOfLines={1}>
          @{row.username ?? "player"} · {row.full_name}
        </Text>
        <Text style={styles.meta}>
          {row.players} {row.players === 1 ? "player" : "players"} · {row.role} ·{" "}
          {row.amount === 0 ? "free" : formatRupees(row.amount)}
        </Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>

      {busy ? (
        <ActivityIndicator color={colors.accent} />
      ) : row.arrived_at ? (
        // The Arrived button turns into a calm check mark.
        <Animated.View entering={FadeIn.duration(250)} style={styles.done}>
          <MaterialCommunityIcons name="check-circle" size={18} color={colors.accent} />
          <Text style={styles.doneText}>{arrivedTime}</Text>
        </Animated.View>
      ) : row.no_show ? (
        <Animated.View entering={FadeIn.duration(250)} style={styles.done}>
          <MaterialCommunityIcons name="account-cancel" size={18} color={colors.danger} />
          <Text style={[styles.doneText, styles.noShowText]}>No-show</Text>
        </Animated.View>
      ) : ended ? (
        <PressableScale style={[styles.button, styles.buttonOutline]} onPress={() => run("no_show")}>
          <Text style={[styles.buttonText, styles.buttonOutlineText]}>No-show</Text>
        </PressableScale>
      ) : (
        <PressableScale style={styles.button} onPress={() => run("arrived")}>
          <Text style={styles.buttonText}>Arrived</Text>
        </PressableScale>
      )}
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
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingBottom: spacing.sm,
    borderBottomColor: colors.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  time: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "800",
  },
  total: {
    color: colors.accent,
    fontSize: fontSize.xl,
    fontWeight: "900",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  rowText: {
    flex: 1,
    gap: 1,
  },
  code: {
    color: colors.accent,
    fontSize: fontSize.md,
    fontWeight: "900",
    letterSpacing: 1,
  },
  who: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "600",
  },
  meta: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.sm,
  },
  button: {
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.accent,
  },
  buttonOutline: {
    backgroundColor: "transparent",
    borderColor: colors.danger,
  },
  buttonText: {
    color: colors.onAccent,
    fontSize: fontSize.sm,
    fontWeight: "900",
  },
  buttonOutlineText: {
    color: colors.danger,
  },
  done: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  doneText: {
    color: colors.accent,
    fontSize: fontSize.sm,
    fontWeight: "800",
  },
  noShowText: {
    color: colors.danger,
  },
});
