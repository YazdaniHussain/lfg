import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import type { ComponentProps } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";

export default function WelcomeScreen() {
  const { browseAsGuest } = useAuth();

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <Text style={styles.logo}>LFG</Text>
          <Text style={styles.title}>Looking For Game</Text>
          <Text style={styles.tagline}>Find players. Split the turf.</Text>
        </View>

        <RoleCard
          icon="run-fast"
          title="I want to play"
          text="Find games near you, join open slots and pay only for your spot."
          onPress={() => router.push("/signup/player")}
        />
        <RoleCard
          icon="soccer-field"
          title="I own a turf"
          text="List your turf, fill empty slots and track your earnings."
          onPress={() => router.push("/signup/owner")}
        />

        <Pressable onPress={() => router.push("/login")} style={styles.linkRow}>
          <Text style={styles.linkText}>
            Already have an account? <Text style={styles.linkBold}>Log in</Text>
          </Text>
        </Pressable>

        {/* Changing guest mode makes the root layout show the tabs instead of this screen. */}
        <Pressable onPress={browseAsGuest} style={styles.linkRow}>
          <Text style={styles.linkMuted}>Just looking? Browse turfs without an account</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

type RoleCardProps = {
  icon: ComponentProps<typeof MaterialCommunityIcons>["name"];
  title: string;
  text: string;
  onPress: () => void;
};

function RoleCard({ icon, title, text, onPress }: RoleCardProps) {
  return (
    <Pressable style={({ pressed }) => [styles.card, pressed && styles.pressed]} onPress={onPress}>
      <MaterialCommunityIcons name={icon} size={36} color={colors.accent} />
      <View style={styles.cardTextBox}>
        <Text style={styles.cardTitle}>{title}</Text>
        <Text style={styles.cardText}>{text}</Text>
      </View>
      <MaterialCommunityIcons name="chevron-right" size={28} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flexGrow: 1,
    justifyContent: "center",
    padding: spacing.xl,
    gap: spacing.lg,
  },
  hero: {
    alignItems: "center",
    marginBottom: spacing.xl,
  },
  logo: {
    color: colors.accent,
    fontSize: fontSize.hero,
    fontWeight: "900",
    letterSpacing: 4,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "700",
  },
  tagline: {
    color: colors.textMuted,
    fontSize: fontSize.lg,
    marginTop: spacing.sm,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.lg,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.xl,
  },
  pressed: {
    borderColor: colors.accent,
  },
  cardTextBox: {
    flex: 1,
    gap: spacing.xs,
  },
  cardTitle: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "900",
  },
  cardText: {
    color: colors.textMuted,
    fontSize: fontSize.md,
  },
  linkRow: {
    alignItems: "center",
    paddingVertical: spacing.sm,
  },
  linkText: {
    color: colors.text,
    fontSize: fontSize.md,
  },
  linkBold: {
    color: colors.accent,
    fontWeight: "800",
  },
  linkMuted: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    textDecorationLine: "underline",
  },
});
