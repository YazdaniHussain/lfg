import { View } from "react-native";

import { SegmentedControl } from "@/components/form/segmented-control";
import { TextField } from "@/components/form/text-field";
import type { FormState } from "@/lib/turf-form";
import type { Sport } from "@/lib/turfs";

type Props = { form: FormState; update: (changes: Partial<FormState>) => void };

const SPORT_CHOICES: { value: string; label: string; sports: Sport[] }[] = [
  { value: "cricket", label: "Cricket", sports: ["cricket"] },
  { value: "football", label: "Football", sports: ["football"] },
  { value: "both", label: "Both", sports: ["cricket", "football"] },
];

// Step 1: name, sport(s), indoor/outdoor, address.
export function StepBasics({ form, update }: Props) {
  const sportValue = form.sports.length === 2 ? "both" : (form.sports[0] ?? null);

  return (
    <View style={{ gap: 18 }}>
      <TextField
        label="Turf name"
        icon="soccer-field"
        value={form.name}
        onChangeText={(name) => update({ name })}
        placeholder="e.g. Green Box Arena"
        maxLength={60}
      />
      <SegmentedControl
        label="Sports"
        options={SPORT_CHOICES.map(({ value, label }) => ({ value, label }))}
        value={sportValue}
        onChange={(v) => update({ sports: SPORT_CHOICES.find((c) => c.value === v)!.sports })}
      />
      <SegmentedControl
        label="Type"
        options={[
          { value: "outdoor", label: "Outdoor" },
          { value: "indoor", label: "Indoor" },
        ]}
        value={form.isOutdoor === null ? null : form.isOutdoor ? "outdoor" : "indoor"}
        onChange={(v) => update({ isOutdoor: v === "outdoor" })}
      />
      <TextField
        label="Full address"
        icon="map-marker-outline"
        value={form.address}
        onChangeText={(address) => update({ address })}
        placeholder="Plot, street, area, city"
        multiline
        maxLength={200}
      />
    </View>
  );
}
