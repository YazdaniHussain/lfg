import { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { TurfCard } from "@/components/turf-card";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { supabase } from "@/lib/supabase";
import { fetchNearbyTurfs, type TurfWithDistance } from "@/lib/turfs";

export default function Home() {
  const [turfs, setTurfs] = useState<TurfWithDistance[]>([]);
  const [usingFallback, setUsingFallback] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // TEMPORARY Supabase connection check. Remove in Step 11.
  const [supabaseStatus, setSupabaseStatus] = useState("Checking Supabase...");

  // Bumping this number re-runs the loading effect below ("Try again" button).
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    fetchNearbyTurfs()
      .then(({ items, usingFallback }) => {
        setTurfs(items);
        setUsingFallback(usingFallback);
        setError(null);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [reloadCount]);

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(({ error }) =>
        setSupabaseStatus(error ? `Supabase error: ${error.message}` : "Supabase connected ✓")
      )
      .catch((err: Error) => setSupabaseStatus(`Supabase error: ${err.message}`));
  }, []);

  function retry() {
    setLoading(true);
    setError(null);
    setReloadCount((n) => n + 1);
  }

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <View style={styles.header}>
        <Text style={styles.logo}>LFG</Text>
        <Text style={styles.title}>Turfs near you</Text>
        {usingFallback && !loading && (
          <Text style={styles.note}>Showing distances from Anantapur</Text>
        )}
        <Text style={styles.debug}>{supabaseStatus}</Text>
      </View>

      {loading ? (
        <ActivityIndicator style={styles.centre} size="large" color={colors.accent} />
      ) : error ? (
        <View style={styles.centre}>
          <Text style={styles.errorText}>{`Couldn't load turfs: ${error}`}</Text>
          <Pressable style={styles.retryButton} onPress={retry}>
            <Text style={styles.retryText}>Try again</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={turfs}
          keyExtractor={(item) => item.turf.id}
          renderItem={({ item }) => <TurfCard turf={item.turf} distanceKm={item.km} />}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<Text style={styles.note}>No turfs yet.</Text>}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    gap: spacing.xs,
  },
  logo: {
    color: colors.accent,
    fontSize: fontSize.xxl,
    fontWeight: "900",
    letterSpacing: 2,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.xxl,
    fontWeight: "800",
  },
  note: {
    color: colors.textMuted,
    fontSize: fontSize.md,
  },
  debug: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  list: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  centre: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
    gap: spacing.lg,
  },
  errorText: {
    color: colors.danger,
    fontSize: fontSize.lg,
    textAlign: "center",
  },
  retryButton: {
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
  },
  retryText: {
    color: colors.onAccent,
    fontSize: fontSize.lg,
    fontWeight: "800",
  },
});
