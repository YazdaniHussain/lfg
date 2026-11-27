import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { Appear } from "@/components/appear";
import { PrimaryButton } from "@/components/form/primary-button";
import { StatusPill } from "@/components/owner/status-pill";
import { TurfPhotos } from "@/components/turf-photos";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { deleteMyDocuments, fetchMyTurfs, openLicence, type MyTurf } from "@/lib/owner";

// The owner's own view of one turf: status, licence actions.
export default function OwnerTurfScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [turf, setTurf] = useState<MyTurf | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<"view" | "delete" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false); // two taps to delete
  const [message, setMessage] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    fetchMyTurfs()
      .then((rows) => setTurf(rows.find((t) => t.id === id) ?? null))
      .catch((e: Error) => setMessage(e.message))
      .finally(() => setLoading(false));
  }, [id, reloadCount]);

  if (loading) {
    return <ActivityIndicator style={styles.centre} size="large" color={colors.accent} />;
  }
  if (!turf) {
    return (
      <View style={styles.centre}>
        <Text style={styles.muted}>{message ?? "This turf isn't yours or doesn't exist."}</Text>
      </View>
    );
  }

  async function handleView() {
    if (!turf?.licence_path) return;
    setBusy("view");
    setMessage(null);
    try {
      await openLicence(turf.licence_path); // a link that expires in 60 seconds
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Couldn't open the licence.");
    } finally {
      setBusy(null);
    }
  }

  async function handleDelete() {
    if (!turf?.licence_path) return;
    if (!confirmDelete) {
      setConfirmDelete(true); // first tap only asks
      return;
    }
    setBusy("delete");
    setMessage(null);
    try {
      await deleteMyDocuments(turf.id, turf.licence_path);
      setMessage("Your licence file was deleted.");
      setConfirmDelete(false);
      setReloadCount((n) => n + 1);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Couldn't delete the file.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: turf.name }} />

      <Appear index={0}>
        <TurfPhotos paths={turf.photo_paths} sport={turf.sports[0]} />
      </Appear>

      <Appear index={1} style={styles.section}>
        <Text style={styles.name}>{turf.name}</Text>
        <StatusPill status={turf.status} />
        {turf.status === "hidden" ? (
          <Text style={styles.reason}>{turf.hidden_reason ?? "Hidden"}</Text>
        ) : (
          <Text style={styles.muted}>Players can see and book this turf.</Text>
        )}
      </Appear>

      <Appear index={2} style={styles.card}>
        <View style={styles.cardHeader}>
          <MaterialCommunityIcons name="shield-lock-outline" size={22} color={colors.accent} />
          <Text style={styles.cardTitle}>Trade licence</Text>
        </View>
        <Text style={styles.licence}>{turf.licence_masked}</Text>
        <Text style={styles.muted}>
          {turf.licence_path
            ? "Stored in a private folder only you can open. Links expire after 60 seconds."
            : "No licence file on record (deleted)."}
        </Text>

        {turf.licence_path ? (
          <View style={styles.actions}>
            <PrimaryButton title="View my licence" onPress={handleView} loading={busy === "view"} />
            <PrimaryButton
              title={confirmDelete ? "Tap again to delete for good" : "Delete my documents"}
              variant="outline"
              onPress={handleDelete}
              loading={busy === "delete"}
            />
          </View>
        ) : null}
      </Appear>

      {message ? (
        <Animated.Text entering={FadeIn.duration(200)} style={styles.message}>
          {message}
        </Animated.Text>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.xl,
  },
  centre: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  section: {
    gap: spacing.sm,
  },
  name: {
    color: colors.text,
    fontSize: fontSize.xxl,
    fontWeight: "900",
  },
  reason: {
    color: colors.danger,
    fontSize: fontSize.md,
  },
  muted: {
    color: colors.textMuted,
    fontSize: fontSize.md,
  },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  cardTitle: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "800",
  },
  licence: {
    color: colors.accent,
    fontSize: fontSize.xxl,
    fontWeight: "900",
    letterSpacing: 2,
  },
  actions: {
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  message: {
    color: colors.text,
    fontSize: fontSize.md,
    textAlign: "center",
  },
});
