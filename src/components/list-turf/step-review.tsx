import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { SPORT_LABELS } from "@/constants/sports";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { formatRupees } from "@/lib/pricing";
import { formatHour, maskLicence, type FormState } from "@/lib/turf-form";
import { mediaUrl } from "@/lib/turfs";
import { draftFor } from "@/lib/sport-rules";

type Props = { form: FormState; update: (changes: Partial<FormState>) => void };

// Step 5: everything at a glance (licence number masked) + the confirmation tick.
export function StepReview({ form, update }: Props) {
  const area = Math.round(Number(form.length) * Number(form.width));

  return (
    <View style={styles.wrapper}>
      {form.photoPaths.length > 0 ? (
        <View style={styles.photoRow}>
          {form.photoPaths.map((path) => (
            <Image key={path} source={{ uri: mediaUrl(path) }} style={styles.photo} contentFit="cover" />
          ))}
        </View>
      ) : null}

      <View style={styles.card}>
        <Row label="Name" value={form.name.trim()} />
        <Row label="Sports" value={form.sports.map((s) => SPORT_LABELS[s]).join(" + ")} />
        <Row label="Type" value={form.isOutdoor ? "Outdoor" : "Indoor"} />
        <Row label="Address" value={form.address.trim()} />
        <Row label="Pin" value={form.lat !== null && form.lng !== null ? `${form.lat.toFixed(5)}, ${form.lng.toFixed(5)}` : "-"} />
        <Row label="Size" value={`${form.length} x ${form.width} m (${area.toLocaleString("en-IN")} m²)`} />
        {form.sports.map((s) => (
          <Row
            key={s}
            label={SPORT_LABELS[s]}
            value={`${formatRupees(Number(draftFor(form.sportRules, s).pp))}/person · up to ${draftFor(form.sportRules, s).max} at once`}
          />
        ))}
        <Row label="Whole turf" value={`${formatRupees(Number(form.pricePerHour))}/hour`} />
        <Row label="Hours" value={`${formatHour(form.openHour)} - ${formatHour(form.closeHour)}`} />
        <Row label="Licence no." value={maskLicence(form.licenceNumber)} />
        <Row label="Licence file" value={form.licencePath ? "Uploaded (private)" : "Missing"} last />
      </View>

      <Pressable style={styles.confirmRow} onPress={() => update({ confirmed: !form.confirmed })}>
        <View style={[styles.checkbox, form.confirmed && styles.checkboxOn]}>
          {form.confirmed ? <MaterialCommunityIcons name="check-bold" size={16} color={colors.onAccent} /> : null}
        </View>
        <Text style={styles.confirmText}>I confirm these details are true</Text>
      </Pressable>
    </View>
  );
}

function Row({ label, value, last }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.row, last && styles.rowLast]}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.lg,
  },
  photoRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  photo: {
    flex: 1,
    aspectRatio: 1,
    borderRadius: radius.md,
    maxWidth: 110,
  },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderBottomColor: colors.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowLast: {
    borderBottomWidth: 0,
  },
  rowLabel: {
    color: colors.textMuted,
    fontSize: fontSize.md,
  },
  rowValue: {
    flexShrink: 1,
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "600",
    textAlign: "right",
  },
  confirmRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  checkbox: {
    width: 26,
    height: 26,
    borderRadius: radius.sm,
    borderColor: colors.accent,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxOn: {
    backgroundColor: colors.accent,
  },
  confirmText: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "700",
  },
});
