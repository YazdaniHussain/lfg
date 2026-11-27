import { StyleSheet, Text, View } from "react-native";

import { TextField } from "@/components/form/text-field";
import { HourStepper } from "@/components/list-turf/hour-stepper";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { formatRupees } from "@/lib/pricing";
import { fairPriceCheck, type FormState } from "@/lib/turf-form";

type Props = { form: FormState; update: (changes: Partial<FormState>) => void };

const digitsOnly = (text: string) => text.replace(/[^0-9.]/g, "");

// Step 3: size (area shown live), the two prices, opening hours.
export function StepPricing({ form, update }: Props) {
  const length = Number(form.length);
  const width = Number(form.width);
  const area = length > 0 && width > 0 ? Math.round(length * width) : null;
  const fair = fairPriceCheck(form);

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
        label="Max players (individual bookings)"
        icon="account-group-outline"
        value={form.maxPlayers}
        onChangeText={(t) => update({ maxPlayers: t.replace(/\D/g, "") })}
        keyboardType="number-pad"
        placeholder="14"
      />
      <View style={styles.row}>
        <View style={styles.half}>
          <TextField
            label="₹ per person"
            value={form.pricePerPerson}
            onChangeText={(t) => update({ pricePerPerson: t.replace(/\D/g, "") })}
            keyboardType="number-pad"
            placeholder="100"
          />
        </View>
        <View style={styles.half}>
          <TextField
            label="₹ per hour (whole turf)"
            value={form.pricePerHour}
            onChangeText={(t) => update({ pricePerHour: t.replace(/\D/g, "") })}
            keyboardType="number-pad"
            placeholder="1200"
          />
        </View>
      </View>

      {/* Live fair-price check (same rule as the database). */}
      {fair ? (
        <View style={[styles.fairBox, !fair.ok && styles.fairBoxBad]}>
          <Text style={[styles.fairMain, !fair.ok && styles.fairBad]}>
            Full individual game: {fair.max} x {formatRupees(fair.perPerson)} = {formatRupees(fair.full)}{" "}
            {fair.ok ? "✓" : `(less than ${formatRupees(fair.perHour)})`}
          </Text>
          <Text style={styles.fairSub}>
            {fair.ok
              ? `Individual games need ${fair.needed} players to go ahead or be made private (${formatRupees(fair.perHour)} ÷ ${formatRupees(fair.perPerson)}, rounded up).`
              : "It must earn at least your whole-turf price. Raise the price per person or max players, or lower the price per hour."}
          </Text>
        </View>
      ) : null}

      <View style={styles.row}>
        <HourStepper
          label="Opens"
          value={form.openHour}
          min={0}
          max={23}
          onChange={(openHour) => update({ openHour })}
        />
        <HourStepper
          label="Closes"
          value={form.closeHour}
          min={1}
          max={24}
          onChange={(closeHour) => update({ closeHour })}
        />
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
  fairBox: {
    gap: spacing.xs,
    backgroundColor: colors.accentSurface,
    borderColor: colors.accent,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  fairBoxBad: {
    backgroundColor: colors.dangerSurface,
    borderColor: colors.danger,
  },
  fairMain: {
    color: colors.accent,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  fairBad: {
    color: colors.danger,
  },
  fairSub: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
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
