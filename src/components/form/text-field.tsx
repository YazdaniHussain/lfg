import { StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";

import { colors, fontSize, radius, spacing } from "@/constants/theme";

type Props = TextInputProps & {
  label: string;
  error?: string | null; // red message under the box
  hint?: string | null; // grey or lime message under the box (when no error)
  hintOk?: boolean; // show the hint in lime (e.g. "Username is free")
  prefix?: string; // fixed text before the input, e.g. "+91"
};

export function TextField({ label, error, hint, hintOk, prefix, style, ...inputProps }: Props) {
  return (
    <View style={styles.wrapper}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.box, error ? styles.boxError : null]}>
        {prefix ? <Text style={styles.prefix}>{prefix}</Text> : null}
        <TextInput
          placeholderTextColor={colors.textMuted}
          style={[styles.input, style]}
          {...inputProps}
        />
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
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "700",
  },
  box: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
  },
  boxError: {
    borderColor: colors.danger,
  },
  prefix: {
    color: colors.textMuted,
    fontSize: fontSize.lg,
    marginRight: spacing.sm,
  },
  input: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.lg,
    paddingVertical: spacing.md,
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
