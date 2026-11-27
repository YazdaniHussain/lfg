import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";

import { colors } from "@/constants/theme";

export default function RootLayout() {
  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.text, // back arrow + title colour
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="turf/[id]" options={{ title: "Turf" }} />
        <Stack.Screen name="book/[slotId]" options={{ title: "Book" }} />
        <Stack.Screen name="join/[slotId]" options={{ title: "Join" }} />
      </Stack>
    </>
  );
}
