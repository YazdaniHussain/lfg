import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { Appear } from "@/components/appear";
import { PrimaryButton } from "@/components/form/primary-button";
import { DocCheckCard } from "@/components/owner/doc-check-card";
import { DocsCheckedBadge } from "@/components/owner/docs-badge";
import { StatusPill } from "@/components/owner/status-pill";
import { TurfUpdates } from "@/components/posts/turf-updates";
import { PressableScale } from "@/components/pressable-scale";
import { SmallButton } from "@/components/small-button";
import { TurfPhotos } from "@/components/turf-photos";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import {
  deleteMyDocuments,
  fetchMyTurfs,
  fetchClosedRanges,
  fetchTurfEditable,
  openLicence,
  reopenTurfHours,
  type ClosedRange,
  type MyTurf,
  type TurfEditable,
} from "@/lib/owner";
import { useAuth } from "@/lib/auth";
import { formatRupees, playersNeeded } from "@/lib/pricing";
import { formatDay, formatTimeRange } from "@/lib/time";
import { fetchTournaments, type Tournament } from "@/lib/tournaments";
import { fetchTurfPosts, type TurfPost } from "@/lib/posts";

// The owner's own view of one turf: status, licence actions.
export default function OwnerTurfScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [turf, setTurf] = useState<MyTurf | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<"view" | "delete" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false); // two taps to delete
  const [message, setMessage] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);

  const [prices, setPrices] = useState<TurfEditable | null>(null);
  const { session } = useAuth();

  useEffect(() => {
    fetchMyTurfs()
      .then((rows) => setTurf(rows.find((t) => t.id === id) ?? null))
      .catch((e: Error) => setMessage(e.message))
      .finally(() => setLoading(false));
  }, [id, reloadCount]);

  const [closedRanges, setClosedRanges] = useState<ClosedRange[]>([]);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [posts, setPosts] = useState<TurfPost[]>([]);
  const [reopening, setReopening] = useState<string | null>(null); // fromIso of the range being reopened

  // Coming back from "Edit" or "Close": show the new prices, photos and closed hours.
  useFocusEffect(
    useCallback(() => {
      setReloadCount((n) => n + 1);
      fetchTurfEditable(id)
        .then(setPrices)
        .catch(() => setPrices(null));
      fetchClosedRanges(id)
        .then(setClosedRanges)
        .catch(() => setClosedRanges([]));
      fetchTournaments({ turfId: id, ownerView: true })
        .then(setTournaments)
        .catch(() => setTournaments([]));
      fetchTurfPosts(id)
        .then(setPosts)
        .catch(() => setPosts([]));
    }, [id])
  );

  async function reopen(range: ClosedRange) {
    setReopening(range.fromIso);
    setMessage(null);
    try {
      await reopenTurfHours(id, range.fromIso, range.toIso);
      setClosedRanges((list) => list.filter((r) => r.fromIso !== range.fromIso));
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Couldn't reopen.");
    } finally {
      setReopening(null);
    }
  }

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
        <View style={styles.pillRow}>
          <StatusPill status={turf.status} />
          {turf.doc_check_status === "verified" ? <DocsCheckedBadge small /> : null}
        </View>
        {turf.status === "hidden" ? (
          <Text style={styles.reason}>{turf.hidden_reason ?? "Hidden"}</Text>
        ) : (
          <Text style={styles.muted}>Players can see and book this turf.</Text>
        )}
      </Appear>

      {/* Prices + photos: change them any time. */}
      {prices ? (
        <Appear index={2} style={styles.card}>
          <View style={styles.cardHeader}>
            <MaterialCommunityIcons name="cash-multiple" size={22} color={colors.accent} />
            <Text style={[styles.cardTitle, styles.flex1]}>Prices & photos</Text>
            <View style={styles.editButton}>
              <SmallButton
                title="Edit"
                accent
                onPress={() => router.push({ pathname: "/edit-turf/[id]", params: { id: turf.id } })}
              />
            </View>
          </View>
          <View style={styles.priceRow}>
            <View style={styles.priceCell}>
              <Text style={styles.priceValue}>{formatRupees(prices.price_per_person)}</Text>
              <Text style={styles.muted}>per person · up to {prices.max_players}</Text>
            </View>
            <View style={styles.priceCell}>
              <Text style={styles.priceValue}>{formatRupees(prices.price_per_hour)}</Text>
              <Text style={styles.muted}>per hour · whole turf</Text>
            </View>
          </View>
          <Text style={styles.muted}>
            Individual games need {playersNeeded(prices)} players · {prices.photo_paths.length}{" "}
            {prices.photo_paths.length === 1 ? "photo" : "photos"}
          </Text>
        </Appear>
      ) : null}

      {/* Updates: post news for players (followers get notified) + your posts. */}
      <Appear index={3} style={styles.card}>
        <View style={styles.cardHeader}>
          <MaterialCommunityIcons name="bullhorn-outline" size={22} color={colors.accent} />
          <Text style={[styles.cardTitle, styles.flex1]}>Updates</Text>
        </View>
        {turf.status === "active" ? (
          <PrimaryButton
            title="+ Post an update"
            variant="outline"
            onPress={() => router.push({ pathname: "/post-update/[turfId]", params: { turfId: turf.id } })}
          />
        ) : (
          <Text style={styles.muted}>Your turf is hidden, so you can&apos;t post updates right now.</Text>
        )}
        {posts.length === 0 ? (
          <Text style={styles.muted}>No updates yet. Share news, offers or timings with players.</Text>
        ) : (
          <TurfUpdates
            posts={posts}
            turfName={turf.name}
            canDelete
            onDeleted={(postId) => setPosts((list) => list.filter((p) => p.id !== postId))}
          />
        )}
      </Appear>

      {/* Tournaments at this turf: upcoming ones (tap for registrations) + create. */}
      <Appear index={4} style={styles.card}>
        <View style={styles.cardHeader}>
          <MaterialCommunityIcons name="trophy-outline" size={22} color={colors.accent} />
          <Text style={[styles.cardTitle, styles.flex1]}>Tournaments</Text>
        </View>
        {tournaments.length === 0 ? (
          <Text style={styles.muted}>Run one: players who have played here get a notification.</Text>
        ) : (
          tournaments.map((t) => (
            <PressableScale
              key={t.id}
              style={styles.closedRow}
              onPress={() => router.push({ pathname: "/tournament/[id]", params: { id: t.id } })}
            >
              <View style={styles.flex1}>
                <Text style={[styles.closedDay, t.status === "cancelled" && styles.struck]}>{t.title}</Text>
                <Text style={styles.muted}>
                  {formatDay(t.starts_at)} · {t.status === "cancelled" ? "Cancelled" : `${t.spots_taken}/${t.total_spots} registered`}
                </Text>
              </View>
              <MaterialCommunityIcons name="chevron-right" size={22} color={colors.textMuted} />
            </PressableScale>
          ))
        )}
        <View style={styles.actions}>
          <PrimaryButton
            title="+ Create tournament"
            variant="outline"
            onPress={() => router.push({ pathname: "/create-tournament/[turfId]", params: { turfId: turf.id } })}
          />
        </View>
      </Appear>

      {/* Close for a day or some hours (going out of town, repairs...). */}
      <Appear index={5} style={styles.card}>
        <View style={styles.cardHeader}>
          <MaterialCommunityIcons name="store-remove-outline" size={22} color={colors.accent} />
          <Text style={[styles.cardTitle, styles.flex1]}>Closed days & hours</Text>
        </View>
        {closedRanges.length === 0 ? (
          <Text style={styles.muted}>Open as usual. Can&apos;t open one day? Close it here so nobody books.</Text>
        ) : (
          closedRanges.map((r) => (
            <Animated.View key={r.fromIso} entering={FadeIn.duration(200)} style={styles.closedRow}>
              <View style={styles.flex1}>
                <Text style={styles.closedDay}>{formatDay(r.fromIso)}</Text>
                <Text style={styles.muted}>{formatTimeRange(r.fromIso, r.toIso)}</Text>
              </View>
              <View style={styles.editButton}>
                <SmallButton title="Reopen" onPress={() => reopen(r)} loading={reopening === r.fromIso} />
              </View>
            </Animated.View>
          ))
        )}
        <View style={styles.actions}>
          <PrimaryButton
            title="Close for a day / hours"
            variant="outline"
            onPress={() => router.push({ pathname: "/close-turf/[id]", params: { id: turf.id } })}
          />
        </View>
      </Appear>

      <Appear index={6} style={styles.card}>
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

        {/* AI document check: result, what to fix, Re-check, upload a new licence. */}
        {session ? (
          <DocCheckCard turf={turf} ownerId={session.user.id} onChanged={() => setReloadCount((n) => n + 1)} />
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
  pillRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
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
  flex1: {
    flex: 1,
  },
  editButton: {
    width: 80,
  },
  closedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  struck: {
    textDecorationLine: "line-through",
    color: colors.textMuted,
  },
  closedDay: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  priceRow: {
    flexDirection: "row",
    gap: spacing.md,
  },
  priceCell: {
    flex: 1,
  },
  priceValue: {
    color: colors.text,
    fontSize: fontSize.xxl,
    fontWeight: "900",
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
