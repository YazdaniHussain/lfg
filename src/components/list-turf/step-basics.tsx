import { View } from "react-native";

import { SegmentedControl } from "@/components/form/segmented-control";
import { TextField } from "@/components/form/text-field";
import { SportChips } from "@/components/sport-chips";
import { SPORTS } from "@/constants/sports";
import type { FormState } from "@/lib/turf-form";
import type { Sport } from "@/lib/turfs";

type Props = { form: FormState; update: (changes: Partial<FormState>) => void };

// Step 1: name, sport(s), indoor/outdoor, address.
export function StepBasics({ form, update }: Props) {
  // Tap a sport to add it, tap again to remove it (a turf can have several).
  function toggleSport(sport: Sport) {
    update({
      sports: form.sports.includes(sport) ? form.sports.filter((s) => s !== sport) : [...form.sports, sport],
    });
  }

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
      <SportChips
        label="Sports (tap all that you have)"
        options={SPORTS}
        selected={form.sports}
        onPress={(s) => s !== "all" && toggleSport(s)}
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
