import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { PrimaryButton } from "@/components/form/primary-button";
import { colors, fontSize, spacing } from "@/constants/theme";

// Shown after sign-up when Supabase "Confirm email" is turned on.
export function CheckEmailNotice({ email }: { email: string }) {
  return (
    <View style={styles.box}>
      <MaterialCommunityIcons name="email-check-outline" size={56} color={colors.accent} />
      <Text style={styles.title}>Check your inbox</Text>
      <Text style={styles.text}>
        We sent a confirmation link to {email}. Tap it, then come back and log in.
      </Text>
      <PrimaryButton title="Go to log in" onPress={() => router.replace("/login")} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flex: 1,
    backgroundColor: colors.background,
    justifyContent: "center",
    alignItems: "stretch",
    padding: spacing.xl,
    gap: spacing.lg,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.xxl,
    fontWeight: "900",
    textAlign: "center",
  },
  text: {
    color: colors.textMuted,
    fontSize: fontSize.lg,
    textAlign: "center",
  },
});
