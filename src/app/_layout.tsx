import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { colors } from "@/constants/theme";
import { AuthProvider, useAuth } from "@/lib/auth";

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="light" />
      <RootNavigator />
    </AuthProvider>
  );
}

function RootNavigator() {
  const { session, ready, isGuest } = useAuth();

  // Only on app start: wait until we know if a login was saved, so we don't
  // flash the welcome screen for someone who is already logged in.
  if (!ready) {
    return (
      <View style={styles.splash}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  const signedIn = session !== null;

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.text,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      {/* Tabs: for logged-in users and guests who chose "browse turfs". */}
      <Stack.Protected guard={signedIn || isGuest}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      </Stack.Protected>

      {/* Welcome: only for logged-out users who haven't chosen to browse. */}
      <Stack.Protected guard={!signedIn && !isGuest}>
        <Stack.Screen name="welcome" options={{ headerShown: false }} />
      </Stack.Protected>

      {/* Always reachable. Book/join check for a login themselves. */}
      <Stack.Screen name="login" options={{ title: "Log in" }} />
      <Stack.Screen name="signup/player" options={{ title: "Create player account" }} />
      <Stack.Screen name="signup/owner" options={{ title: "Create owner account" }} />
      <Stack.Screen name="turf/[id]" options={{ title: "Turf" }} />
      <Stack.Screen name="book/[slotId]" options={{ title: "Book" }} />
      <Stack.Screen name="join/[slotId]" options={{ title: "Join" }} />
      <Stack.Screen name="notifications" options={{ title: "Notifications" }} />
      <Stack.Screen name="edit-profile" options={{ title: "Edit profile" }} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
  },
});
