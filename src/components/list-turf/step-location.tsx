import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useState } from "react";
import { ActivityIndicator, Platform, StyleSheet, Text, View } from "react-native";

import { TurfMap } from "@/components/map/turf-map";
import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { getUserLocation } from "@/lib/location";
import type { FormState } from "@/lib/turf-form";

type Props = { form: FormState; update: (changes: Partial<FormState>) => void };

const ANANTAPUR = { lat: 14.6819, lng: 77.6006 };

// Step 2: drag the pin onto the exact spot (the "no other turf within 30 m"
// check uses this), or jump to where you're standing.
export function StepLocation({ form, update }: Props) {
  const [locating, setLocating] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  // The phone map only reads its starting position once; a new key re-opens it
  // at the new spot after "Use my current location".
  const [mapKey, setMapKey] = useState(0);

  const pin = form.lat !== null && form.lng !== null ? { lat: form.lat, lng: form.lng } : ANANTAPUR;

  async function useMyLocation() {
    setLocating(true);
    setNote(null);
    const here = await getUserLocation({ precise: true });
    setLocating(false);
    if (here.isFallback) {
      setNote("Couldn't get your location. Drag the pin onto your turf instead.");
      return;
    }
    update({ lat: here.lat, lng: here.lng });
    setMapKey((k) => k + 1);
  }

  return (
    <View style={styles.wrapper}>
      <Text style={styles.hint}>
        {Platform.OS === "web" ? "Drag" : "Press and hold, then drag"} the lime pin onto your turf.
      </Text>
      <View style={styles.mapBox}>
        <TurfMap
          key={mapKey}
          center={pin}
          zoom="close"
          markers={[]}
          draggablePin={pin}
          onPinMove={(p) => update({ lat: p.lat, lng: p.lng })}
        />
      </View>

      <PressableScale style={styles.locateButton} onPress={useMyLocation} disabled={locating}>
        {locating ? (
          <ActivityIndicator size="small" color={colors.accent} />
        ) : (
          <MaterialCommunityIcons name="crosshairs-gps" size={20} color={colors.accent} />
        )}
        <Text style={styles.locateText}>Use my current location</Text>
      </PressableScale>

      {note ? <Text style={styles.note}>{note}</Text> : null}
      <Text style={styles.coords}>
        {form.lat !== null && form.lng !== null
          ? `Pin at ${form.lat.toFixed(5)}, ${form.lng.toFixed(5)}`
          : "Pin not placed yet"}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.md,
  },
  hint: {
    color: colors.textMuted,
    fontSize: fontSize.md,
  },
  mapBox: {
    height: 320,
    borderRadius: radius.lg,
    overflow: "hidden",
    borderColor: colors.border,
    borderWidth: 1,
  },
  locateButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    borderColor: colors.accent,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingVertical: spacing.md,
  },
  locateText: {
    color: colors.accent,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  note: {
    color: colors.danger,
    fontSize: fontSize.sm,
  },
  coords: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    textAlign: "center",
  },
});
