import { StyleSheet, Text, View } from "react-native";

import { TextField } from "@/components/form/text-field";
import { HourStepper } from "@/components/list-turf/hour-stepper";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { SportRulesEditor } from "@/components/owner/sport-rules-editor";
import type { FormState } from "@/lib/turf-form";

type Props = { form: FormState; update: (changes: Partial<FormState>) => void };

const digitsOnly = (text: string) => text.replace(/[^0-9.]/g, "");

// Step 3: size (area shown live), the two prices, opening hours.
export function StepPricing({ form, update }: Props) {
  const length = Number(form.length);
  const width = Number(form.width);
  const area = length > 0 && width > 0 ? Math.round(length * width) : null;

  return (
    <View style={styles.wrapper}>
      <View style={styles.row}>
        <View style={styles.half}>
          <TextField
            label="Length (m)"
            value={form.length}
            onChangeText={(t) => update({ length: digitsOnly(t) })}
            keyboardType="decimal-pad"
            placeholder="40"
          />
        </View>
        <View style={styles.half}>
          <TextField
            label="Width (m)"
            value={form.width}
            onChangeText={(t) => update({ width: digitsOnly(t) })}
            keyboardType="decimal-pad"
            placeholder="25"
          />
        </View>
      </View>
      <View style={styles.areaBox}>
        <Text style={styles.areaLabel}>AREA</Text>
        <Text style={styles.areaValue}>{area ? `${area.toLocaleString("en-IN")} m²` : "-"}</Text>
      </View>

      <TextField
        label="₹ per hour (whole turf, any sport)"
        icon="cash"
        value={form.pricePerHour}
        onChangeText={(t) => update({ pricePerHour: t.replace(/\D/g, "") })}
        keyboardType="number-pad"
        placeholder="1200"
      />

      {/* 063: per sport: how many play at once + price per person (live fair-price check) */}
      <SportRulesEditor
        sports={form.sports}
        drafts={form.sportRules}
        pricePerHour={Number(form.pricePerHour) || 0}
        onChange={(sportRules) => update({ sportRules })}
      />

      <View style={styles.row}>
        <HourStepper label="Opens" value={form.openHour} min={0} max={23} onChange={(openHour) => update({ openHour })} />
        <HourStepper label="Closes" value={form.closeHour} min={1} max={24} onChange={(closeHour) => update({ closeHour })} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 18,
  },
  row: {
    flexDirection: "row",
    gap: spacing.md,
  },
  half: {
    flex: 1,
  },
  areaBox: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    backgroundColor: colors.card,
    borderColor: colors.accent,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  areaLabel: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "800",
    letterSpacing: 1.5,
  },
  areaValue: {
    color: colors.accent,
    fontSize: fontSize.xxl,
    fontWeight: "900",
  },
});
