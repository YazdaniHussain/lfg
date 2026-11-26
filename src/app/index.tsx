import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { supabase } from "@/lib/supabase";

export default function Index() {
  // TEMPORARY Supabase connection check. Remove in Step 11.
  const [status, setStatus] = useState("Checking Supabase...");

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ error }) => {
        setStatus(error ? `Supabase error: ${error.message}` : "Supabase connected ✓");
      })
      .catch((err: Error) => setStatus(`Supabase error: ${err.message}`));
  }, []);

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style="light" />

      <Text style={styles.logo}>LFG</Text>
      <Text style={styles.title}>Looking For Game</Text>
      <Text style={styles.tagline}>Find players. Split the turf.</Text>

      <Text style={styles.check}>{status}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0B0B0B",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  logo: {
    color: "#C6FF00",
    fontSize: 96,
    fontWeight: "900",
    letterSpacing: 4,
  },
  title: {
    color: "#FFFFFF",
    fontSize: 22,
    fontWeight: "700",
    marginTop: 4,
  },
  tagline: {
    color: "#8A8A8A",
    fontSize: 16,
    marginTop: 12,
  },
  check: {
    color: "#C6FF00",
    fontSize: 14,
    marginTop: 40,
  },
});
