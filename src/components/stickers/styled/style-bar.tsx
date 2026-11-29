import { ScrollView, StyleSheet, Text, View } from "react-native";

import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { tapLight } from "@/lib/haptics";
import { STICKER_STYLES } from "@/lib/sticker-styles";

// A sliding row of style chips (Chrome, Acid, Sticker, Aura, Swiss, Sort, 8-Bit).
// Each chip shows a two-colour swatch of its style. Game stickers also get
// "Original" first: the generative art (with Remix).
const ORIGINAL = { id: "original", label: "Original", swatch: ["#0B0B0B", "#C6FF00"] } as const;

export function StyleBar<T extends string>(props: {
  value: T;
  onChange: (id: T) => void;
  withOriginal?: boolean;
}) {
  const { value, onChange, withOriginal } = props;
  const options = [...(withOriginal ? [ORIGINAL] : []), ...STICKER_STYLES] as { id: T; label: string; swatch: readonly [string, string] }[];
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {options.map((s) => {
        const on = s.id === value;
        return (
          <PressableScale
            key={s.id}
            onPress={() => {
              tapLight();
              onChange(s.id);
            }}
            style={[styles.chip, on && styles.chipOn]}
            accessibilityLabel={`${s.label} style`}
          >
            <View style={[styles.swatch, { backgroundColor: s.swatch[0] }]}>
              <View style={[styles.swatchHalf, { backgroundColor: s.swatch[1] }]} />
            </View>
            <Text style={[styles.label, on && styles.labelOn]}>{s.label}</Text>
          </PressableScale>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: spacing.sm,
    paddingVertical: 2,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    borderColor: colors.border,
    borderWidth: 1.5,
    borderRadius: radius.pill,
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.card,
  },
  chipOn: {
    borderColor: colors.accent,
    backgroundColor: colors.accentSurface,
  },
  swatch: {
    width: 18,
    height: 18,
    borderRadius: 9,
    overflow: "hidden",
    borderColor: "rgba(255,255,255,0.3)",
    borderWidth: 1,
  },
  swatchHalf: {
    position: "absolute",
    right: 0,
    top: 0,
    bottom: 0,
    width: 9,
  },
  label: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
  labelOn: {
    color: colors.accent,
    fontWeight: "900",
  },
});
