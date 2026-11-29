import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput } from "react-native";
import Animated, { Easing, FadeInDown } from "react-native-reanimated";

import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, noFocusRing, radius, spacing } from "@/constants/theme";

// "Have a code?" -> type a friend's booking code -> open its claim page.
export function HaveACode() {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");

  const clean = code.trim().toUpperCase();
  const valid = /^LFG-[A-Z0-9]{4,8}$/.test(clean);

  function go() {
    if (!valid) return;
    router.push({ pathname: "/claim/[code]", params: { code: clean } });
    setCode("");
    setOpen(false);
  }

  if (!open) {
    return (
      <Pressable style={styles.link} onPress={() => setOpen(true)}>
        <MaterialCommunityIcons name="ticket-confirmation-outline" size={18} color={colors.accent} />
        <Text style={styles.linkText}>Have a friend&apos;s booking code?</Text>
      </Pressable>
    );
  }

  return (
    <Animated.View entering={FadeInDown.duration(220).easing(Easing.out(Easing.cubic))} style={styles.row}>
      <TextInput
        value={code}
        onChangeText={(t) => setCode(t.toUpperCase())}
        placeholder="LFG-7Q2K9C"
        placeholderTextColor={colors.textMuted}
        autoCapitalize="characters"
        autoCorrect={false}
        autoFocus
        maxLength={12}
        onSubmitEditing={go}
        style={[styles.input, noFocusRing]}
      />
      <PressableScale style={[styles.go, !valid && styles.goOff]} onPress={go} disabled={!valid}>
        <MaterialCommunityIcons name="arrow-right" size={22} color={colors.onAccent} />
      </PressableScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  link: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  linkText: {
    color: colors.accent,
    fontSize: fontSize.md,
    fontWeight: "700",
  },
  row: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  input: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "800",
    letterSpacing: 2,
    backgroundColor: colors.card,
    borderColor: colors.accent,
    borderWidth: 1.5,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    outlineWidth: 0,
  },
  go: {
    width: 48,
    borderRadius: radius.md,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  goOff: {
    opacity: 0.4,
  },
});
