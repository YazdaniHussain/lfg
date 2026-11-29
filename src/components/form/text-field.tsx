import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useState, type ComponentProps } from "react";
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";

import { colors, fontSize, noFocusRing, radius, spacing } from "@/constants/theme";

type Props = TextInputProps & {
  label: string;
  icon?: ComponentProps<typeof MaterialCommunityIcons>["name"]; // shown at the left of the box
  error?: string | null; // red message under the box
  hint?: string | null; // grey or lime message under the box (when no error)
  hintOk?: boolean; // show the hint in lime (e.g. "Username is free")
  prefix?: string; // fixed text before the input, e.g. "+91"
};

export function TextField({
  label,
  icon,
  error,
  hint,
  hintOk,
  prefix,
  style,
  secureTextEntry,
  onFocus,
  onBlur,
  ...inputProps
}: Props) {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true); // for password boxes: dots or plain text

  // Lime while typing, red on error, grey otherwise.
  const tint = error ? colors.danger : focused ? colors.accent : colors.textMuted;

  return (
    <View style={styles.wrapper}>
      <Text style={styles.label}>{label}</Text>
      <View
        style={[styles.box, focused && styles.boxFocused, error ? styles.boxError : null]}
      >
        {icon ? <MaterialCommunityIcons name={icon} size={20} color={tint} /> : null}
        {prefix ? <Text style={styles.prefix}>{prefix}</Text> : null}
        <TextInput
          placeholderTextColor={colors.textMuted}
          style={[styles.input, noFocusRing, style]}
          secureTextEntry={secureTextEntry && hidden}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          {...inputProps}
        />
        {secureTextEntry ? (
          <Pressable
            onPress={() => setHidden((h) => !h)}
            hitSlop={10}
            accessibilityLabel={hidden ? "Show password" : "Hide password"}
          >
            <MaterialCommunityIcons
              name={hidden ? "eye-outline" : "eye-off-outline"}
              size={20}
              color={colors.textMuted}
            />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text style={styles.error}>{error}</Text>
      ) : hint ? (
        <Text style={[styles.hint, hintOk && styles.hintOk]}>{hint}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.xs,
  },
  label: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "700",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  box: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1.5,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
  },
  boxFocused: {
    borderColor: colors.accent,
    backgroundColor: colors.accentSurface, // card colour with a hint of lime
  },
  boxError: {
    borderColor: colors.danger,
  },
  prefix: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "700",
  },
  input: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.lg,
    paddingVertical: spacing.md,
    outlineWidth: 0, // web: hide the browser's own focus ring; we draw our own
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.sm,
  },
  hint: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  hintOk: {
    color: colors.accent,
  },
});
