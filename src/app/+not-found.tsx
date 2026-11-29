import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, Stack } from "expo-router";
import { StyleSheet, Text, View } from "react-native";

import { Appear } from "@/components/appear";
import { PrimaryButton } from "@/components/form/primary-button";
import { colors, fontSize, radius, spacing } from "@/constants/theme";

// Any link that doesn't match a screen (an old shared link, a typo in the
// address) lands here instead of the router's default page.
export default function NotFoundScreen() {
  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: "Not found" }} />
      <Appear index={0} style={styles.iconCircle}>
        <MaterialCommunityIcons name="map-marker-question-outline" size={44} color={colors.accent} />
      </Appear>
      <Appear index={1}>
        <Text style={styles.title}>Out of bounds</Text>
      </Appear>
      <Appear index={2}>
        <Text style={styles.text}>This page doesn&apos;t exist, or the link has expired.</Text>
      </Appear>
      <Appear index={3} style={styles.button}>
        <PrimaryButton title="Back to LFG" onPress={() => router.replace("/")} />
      </Appear>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
    gap: spacing.md,
  },
  iconCircle: {
    width: 96,
    height: 96,
    borderRadius: radius.pill,
    backgroundColor: colors.accentSurface,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    color: colors.text,
    fontSize: fontSize.xxl,
    fontWeight: "900",
    textAlign: "center",
  },
  text: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    textAlign: "center",
  },
  button: {
    alignSelf: "stretch",
    marginTop: spacing.md,
  },
});
