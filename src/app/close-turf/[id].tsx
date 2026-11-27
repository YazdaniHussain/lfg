import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { Appear } from "@/components/appear";
import { SuccessBurst } from "@/components/booking/success-burst";
import { DateChips } from "@/components/date-chips";
import { PrimaryButton } from "@/components/form/primary-button";
import { SegmentedControl } from "@/components/form/segmented-control";
import { HourStepper } from "@/components/list-turf/hour-stepper";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import {
  closeTurfHours,
  fetchTurfEditable,
  previewCloseTurf,
  type ClosePreview,
  type CloseResult,
} from "@/lib/owner";
import { formatRupees } from "@/lib/pricing";
import { nextDays, type DayOption } from "@/lib/time";
import { useCountUp } from "@/lib/use-count-up";

const DAYS = nextDays(14); // slots exist 14 days ahead
const HOUR_MS = 3600 * 1000;

// Owner: close the turf for a whole day or some hours (going out of town,
// repairs...). Shows what will happen before anything changes.
export default function CloseTurfScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  const [hours, setHours] = useState<{ open: number; close: number } | null>(null);
  const [day, setDay] = useState<DayOption>(DAYS[0]);
  const [span, setSpan] = useState<"day" | "hours">("day");
  const [fromHour, setFromHour] = useState(0);
  const [toHour, setToHour] = useState(24);
  const [booked, setBooked] = useState<"cancel" | "keep">("cancel");
  const [preview, setPreview] = useState<ClosePreview | null>(null);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<CloseResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // The turf's opening hours decide which hours you can pick.
  useEffect(() => {
    fetchTurfEditable(id)
      .then((t) => {
        setHours({ open: t.open_hour, close: t.close_hour });
        setFromHour(t.open_hour);
        setToHour(t.close_hour);
      })
      .catch((e: Error) => setError(e.message));
  }, [id]);

  // The time range being closed, as UTC timestamps for the database.
  const dayStart = new Date(day.startIso).getTime(); // IST midnight
  const fromIso = span === "day" ? day.startIso : new Date(dayStart + fromHour * HOUR_MS).toISOString();
  const toIso = span === "day" ? day.endIso : new Date(dayStart + toHour * HOUR_MS).toISOString();

  // Live preview whenever the range changes (nothing is changed yet).
  useEffect(() => {
    let ignore = false;
    previewCloseTurf(id, fromIso, toIso)
      .then((p) => {
        if (!ignore) setPreview(p);
      })
      .catch((e: Error) => {
        if (!ignore) setError(e.message);
      });
    return () => {
      ignore = true;
    };
  }, [id, fromIso, toIso]);

  const cancelBooked = booked === "cancel";
  const willClose = (preview?.free_hours ?? 0) + (cancelBooked ? (preview?.booked_hours ?? 0) : 0);
  const shownFree = useCountUp(preview?.free_hours ?? 0, 300);
  const shownBooked = useCountUp(preview?.booked_hours ?? 0, 300);

  async function close() {
    setSaving(true);
    setError(null);
    try {
      setResult(await closeTurfHours(id, fromIso, toIso, cancelBooked));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't close the turf.");
    } finally {
      setSaving(false);
    }
  }

  if (!hours) {
    return (
      <View style={styles.centre}>
        {error ? <Text style={styles.error}>{error}</Text> : <ActivityIndicator size="large" color={colors.accent} />}
      </View>
    );
  }

  if (result) {
    return (
      <View style={styles.centre}>
        <SuccessBurst />
        <Animated.Text entering={FadeIn.delay(250).duration(300)} style={styles.doneTitle}>
          Closed {result.closed} {result.closed === 1 ? "hour" : "hours"}
        </Animated.Text>
        <Animated.Text entering={FadeIn.delay(350).duration(300)} style={styles.muted}>
          {result.cancelled > 0
            ? `${result.cancelled} booked ${result.cancelled === 1 ? "game was" : "games were"} cancelled and ${formatRupees(result.refunded)} refunded. Every player got a notification.`
            : "Players will see these hours as Closed."}
          {result.kept > 0 ? ` ${result.kept} booked ${result.kept === 1 ? "game stays" : "games stay"} on.` : ""}
        </Animated.Text>
        <Animated.View entering={FadeIn.delay(450).duration(300)} style={styles.doneButton}>
          <PrimaryButton title="Done" onPress={() => router.back()} />
        </Animated.View>
      </View>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Appear index={0} style={styles.section}>
        <Text style={styles.heading}>Which day?</Text>
        <DateChips days={DAYS} selectedKey={day.key} onSelect={setDay} />
      </Appear>

      <Appear index={1} style={styles.section}>
        <SegmentedControl
          options={[
            { value: "day", label: "Whole day" },
            { value: "hours", label: "Some hours" },
          ]}
          value={span}
          onChange={setSpan}
        />
        {span === "hours" ? (
          <Animated.View entering={FadeIn.duration(220)} style={styles.row}>
            <HourStepper
              label="From"
              value={fromHour}
              min={hours.open}
              max={hours.close - 1}
              onChange={(h) => {
                setFromHour(h);
                if (toHour <= h) setToHour(h + 1);
              }}
            />
            <HourStepper label="To" value={toHour} min={fromHour + 1} max={hours.close} onChange={setToHour} />
          </Animated.View>
        ) : null}
      </Appear>

      {/* What will happen: free hours close; booked hours depend on your choice below. */}
      <Appear index={2} style={styles.preview}>
        <View style={styles.previewRow}>
          <View style={styles.previewCell}>
            <Text style={styles.previewBig}>{shownFree}</Text>
            <Text style={styles.muted}>free {preview?.free_hours === 1 ? "hour closes" : "hours close"}</Text>
          </View>
          <View style={styles.previewCell}>
            <Text style={[styles.previewBig, (preview?.booked_hours ?? 0) > 0 && styles.warn]}>{shownBooked}</Text>
            <Text style={styles.muted}>{preview?.booked_hours === 1 ? "hour has" : "hours have"} bookings</Text>
          </View>
        </View>
        {(preview?.already_closed ?? 0) > 0 ? (
          <Text style={styles.muted}>{preview?.already_closed} already closed.</Text>
        ) : null}
      </Appear>

      {preview && preview.booked_hours > 0 ? (
        <Animated.View entering={FadeIn.duration(250)} style={styles.section}>
          <SegmentedControl
            label={`Booked hours: ${preview.players} players paid ${formatRupees(preview.amount)}`}
            options={[
              { value: "cancel", label: "Cancel & refund" },
              { value: "keep", label: "Keep them" },
            ]}
            value={booked}
            onChange={setBooked}
            hint={
              cancelBooked
                ? "Every player gets their money back and a notification. Use this if you really can't open."
                : "Those games still happen; only the free hours close."
            }
          />
        </Animated.View>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Appear index={3}>
        <PrimaryButton
          title={
            willClose === 0
              ? "Nothing to close here"
              : `Close ${willClose} ${willClose === 1 ? "hour" : "hours"}${cancelBooked && (preview?.amount ?? 0) > 0 ? ` & refund ${formatRupees(preview!.amount)}` : ""}`
          }
          onPress={close}
          loading={saving}
          disabled={willClose === 0}
        />
      </Appear>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.xl,
    paddingBottom: spacing.xxl,
  },
  centre: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
    gap: spacing.md,
  },
  section: {
    gap: spacing.md,
  },
  heading: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "800",
  },
  row: {
    flexDirection: "row",
    gap: spacing.md,
  },
  preview: {
    gap: spacing.sm,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  previewRow: {
    flexDirection: "row",
    gap: spacing.md,
  },
  previewCell: {
    flex: 1,
  },
  previewBig: {
    color: colors.accent,
    fontSize: 40,
    fontWeight: "900",
  },
  warn: {
    color: colors.danger,
  },
  doneTitle: {
    color: colors.text,
    fontSize: fontSize.xxl,
    fontWeight: "900",
  },
  doneButton: {
    alignSelf: "stretch",
    marginTop: spacing.lg,
  },
  muted: {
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
