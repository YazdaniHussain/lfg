import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, FadeIn, FadeInDown } from "react-native-reanimated";

import { Appear } from "@/components/appear";
import { ShareInLfgButton } from "@/components/chat/chat-buttons";
import { FAKE_PAYMENT_MS, PaymentProgress } from "@/components/booking/payment-progress";
import { SpotsStepper } from "@/components/booking/spots-stepper";
import { SuccessBurst } from "@/components/booking/success-burst";
import { FormScreen } from "@/components/form/form-screen";
import { PrimaryButton } from "@/components/form/primary-button";
import { TextField } from "@/components/form/text-field";
import { MoreMenu } from "@/components/more-menu";
import { PressableScale } from "@/components/pressable-scale";
import { FillBar, KindBadge, Poster } from "@/components/tournaments/tournament-card";
import { SPORT_ICONS, SPORT_LABELS } from "@/constants/sports";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { openDirections } from "@/lib/navigation";
import { formatRupees, withdrawFee } from "@/lib/pricing";
import { formatDay, formatTimeRange } from "@/lib/time";
import {
  cancelTournament,
  fetchMyEntries,
  fetchRegistrations,
  fetchTournament,
  fillingFast,
  registerTournament,
  spotsLeft,
  useLiveTournaments,
  WITHDRAW_CUTOFF_MS,
  withdrawTournament,
  type Registration,
  type Tournament,
  type TournamentEntry,
} from "@/lib/tournaments";
import { useCountUp } from "@/lib/use-count-up";

export default function TournamentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, profile } = useAuth();
  const isPlayer = profile?.role === "player";

  const [t, setT] = useState<Tournament | null>(null);
  const [entry, setEntry] = useState<TournamentEntry | null>(null);
  const [registrations, setRegistrations] = useState<Registration[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [teamName, setTeamName] = useState("");
  const [players, setPlayers] = useState<number | null>(null); // null = default (full team)
  const [phase, setPhase] = useState<"form" | "paying" | "done">("form");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    Promise.all([fetchTournament(id), isPlayer ? fetchMyEntries() : Promise.resolve(null)])
      .then(([row, entries]) => {
        setT(row);
        setEntry(entries?.get(id) ?? null);
        // The organiser also sees who registered.
        if (row && session && row.owner_id === session.user.id) {
          fetchRegistrations(id)
            .then(setRegistrations)
            .catch(() => setRegistrations([]));
        }
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [id, isPlayer, session]);

  // Live: spots change the moment anyone registers.
  useLiveTournaments(`id=eq.${id}`, (u) => setT((old) => (old ? { ...old, ...u } : old)));

  const left = t ? spotsLeft(t) : 0;
  const shownLeft = useCountUp(left, 400);

  if (loading) {
    return <ActivityIndicator style={styles.centre} size="large" color={colors.accent} />;
  }
  if (!t) {
    return (
      <View style={styles.centre}>
        <Text style={styles.muted}>{error ?? "This tournament isn't available."}</Text>
      </View>
    );
  }

  const isOrganiser = !!session && t.owner_id === session.user.id;
  const started = new Date(t.starts_at).getTime() <= new Date().getTime();
  const cancelled = t.status === "cancelled";
  const canRegister = isPlayer && !entry && !cancelled && !started && left > 0;
  const teamPlayers = players ?? t.players_per_team;
  // Same 24-hour rule as withdraw_tournament in the database.
  const canWithdraw =
    !!entry && !cancelled && new Date(t.starts_at).getTime() - new Date().getTime() >= WITHDRAW_CUTOFF_MS;

  // Called by the ⋯ menu after you confirm. The database refunds and frees the spot.
  async function withdraw() {
    if (!t) return;
    await withdrawTournament(t.id);
    setEntry(null);
    setPhase("form");
    setT({ ...t, spots_taken: Math.max(0, t.spots_taken - 1), status: "open" });
  }

  async function register() {
    if (!t) return;
    if (t.unit === "team" && teamName.trim().length < 2) {
      setError("Give your team a name (at least 2 characters).");
      return;
    }
    setError(null);
    setPhase("paying");
    if (t.entry_fee > 0) await new Promise((resolve) => setTimeout(resolve, FAKE_PAYMENT_MS)); // simulated payment
    try {
      const result = await registerTournament(
        t.id,
        t.unit === "team" ? teamName.trim() : null,
        t.unit === "team" ? teamPlayers : 1
      );
      setEntry(result);
      setPhase("done");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't register.");
      setPhase("form");
    }
  }

  async function handleCancel() {
    if (!t) return;
    setCancelling(true);
    setError(null);
    try {
      await cancelTournament(t.id);
      setT({ ...t, status: "cancelled" });
      setRegistrations((list) => list?.map((r) => ({ ...r, status: "cancelled" as const })) ?? null);
      setConfirmCancel(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't cancel.");
    } finally {
      setCancelling(false);
    }
  }

  if (phase === "paying") {
    return <PaymentProgress amount={t.entry_fee} />;
  }

  return (
    <FormScreen contentStyle={styles.content}>
      <Stack.Screen options={{ title: t.title }} />

      <Appear index={0} style={styles.posterBox}>
        <Poster tournament={t} height={200} />
      </Appear>

      <Appear index={1} style={styles.section}>
        <View style={styles.badgeRow}>
          <KindBadge kind={t.kind} />
          <View style={styles.sportTag}>
            <MaterialCommunityIcons name={SPORT_ICONS[t.sport]} size={14} color={colors.accent} />
            <Text style={styles.sportText}>{SPORT_LABELS[t.sport]}</Text>
          </View>
          {fillingFast(t) ? <Text style={styles.hot}>🔥 Filling fast</Text> : null}
        </View>
        <Text style={styles.title}>{t.title}</Text>
        <Text style={styles.when}>
          {formatDay(t.starts_at)} · {formatTimeRange(t.starts_at, t.ends_at)}
        </Text>
        <PressableScale onPress={() => router.push({ pathname: "/turf/[id]", params: { id: t.turf_id } })}>
          <Text style={styles.turfLink}>{t.turf.name} ›</Text>
        </PressableScale>
        <Text style={styles.muted}>{t.turf.address}</Text>
      </Appear>

      {cancelled ? (
        <Appear index={2} style={styles.cancelledBox}>
          <MaterialCommunityIcons name="close-octagon-outline" size={22} color={colors.danger} />
          <Text style={styles.cancelledText}>This tournament was cancelled. Everyone who registered was refunded.</Text>
        </Appear>
      ) : null}

      {/* The numbers: entry fee, spots left (live), prize. */}
      <Appear index={2} style={styles.stats}>
        <Stat value={t.entry_fee === 0 ? "Free" : formatRupees(t.entry_fee)} label={`per ${t.unit}`} highlight />
        <Stat
          value={cancelled ? "-" : left === 0 ? "Full" : String(shownLeft)}
          label={`of ${t.total_spots} ${t.unit} spots left`}
        />
        {t.unit === "team" ? <Stat value={String(t.players_per_team)} label="players per team" /> : null}
      </Appear>
      {!cancelled ? (
        <Appear index={3}>
          <FillBar share={t.spots_taken / t.total_spots} hot={fillingFast(t)} />
        </Appear>
      ) : null}

      {t.prize ? (
        <Appear index={3} style={styles.prize}>
          <MaterialCommunityIcons name="trophy" size={26} color={colors.onAccent} />
          <View style={styles.flex1}>
            <Text style={styles.prizeLabel}>PRIZE</Text>
            <Text style={styles.prizeText}>{t.prize}</Text>
          </View>
        </Appear>
      ) : null}

      {t.rules ? (
        <Appear index={4} style={styles.card}>
          <Text style={styles.cardTitle}>Rules</Text>
          <Text style={styles.rules}>{t.rules}</Text>
        </Appear>
      ) : null}

      <Appear index={4}>
        <PressableScale style={styles.navigate} onPress={() => openDirections(t.turf.lat, t.turf.lng)}>
          <MaterialCommunityIcons name="navigation-variant" size={20} color={colors.onAccent} />
          <Text style={styles.navigateText}>Navigate</Text>
        </PressableScale>
      </Appear>

      {/* Registered: your entry, like a ticket. */}
      {entry ? (
        <Animated.View entering={FadeInDown.duration(350).easing(Easing.out(Easing.cubic))} style={styles.ticket}>
          {/* ⋯ at the top right: withdraw (until 24 hours before the start). */}
          {canWithdraw ? (
            <View style={styles.ticketMenu}>
              <MoreMenu
                items={[
                  {
                    label: "Withdraw & refund",
                    icon: "account-remove-outline",
                    confirm: `Withdraw ${entry.team_name ? `Team ${entry.team_name}` : "your entry"}?${entry.amount > 0 ? ` You get ${formatRupees(entry.amount - withdrawFee(entry.amount))} back (${formatRupees(withdrawFee(entry.amount))} cancellation fee, 20%).` : ""} Your spot opens up for others.`,
                    confirmLabel: "Withdraw",
                    onPress: withdraw,
                  },
                ]}
              />
            </View>
          ) : null}
          {phase === "done" ? <SuccessBurst /> : null}
          <Text style={styles.ticketKicker}>YOU&apos;RE IN</Text>
          <Text style={styles.ticketTitle}>{entry.team_name ? `Team ${entry.team_name}` : "Solo entry"}</Text>
          <Text style={styles.muted}>
            {entry.players} {entry.players === 1 ? "player" : "players"} ·{" "}
            {entry.amount === 0 ? "Free entry" : `${formatRupees(entry.amount)} paid`}
          </Text>
          <Text style={styles.muted}>Turn up at {t.turf.name} before the start. The organiser has your name.</Text>
          {/* The reward: kit, bracket or lineup stickers from real data. */}
          <PressableScale
            style={styles.crestButton}
            onPress={() => router.push({ pathname: "/sticker", params: { kind: "tournament", tournamentId: t.id } })}
          >
            <MaterialCommunityIcons name="shield-star-outline" size={20} color={colors.onAccent} />
            <Text style={styles.crestText}>{entry.team_name ? "Make your team sticker" : "Make your tournament sticker"}</Text>
          </PressableScale>
          <ShareInLfgButton tournamentId={t.id} label={entry.team_name ? "Send to your team in LFG chat" : "Share in LFG chat"} />
          {!canWithdraw && !started && !cancelled ? (
            <Text style={styles.muted}>Withdrawals closed (24 hours before the start).</Text>
          ) : null}
        </Animated.View>
      ) : null}

      {/* Register (players). */}
      {canRegister ? (
        <Appear index={5} style={styles.card}>
          <Text style={styles.cardTitle}>{t.unit === "team" ? "Register your team" : "Register"}</Text>
          {t.unit === "team" ? (
            <>
              <TextField
                label="Team name"
                icon="shield-outline"
                value={teamName}
                onChangeText={setTeamName}
                maxLength={30}
                placeholder="e.g. Night Owls"
              />
              <SpotsStepper
                value={teamPlayers}
                min={1}
                max={t.players_per_team}
                onChange={setPlayers}
                caption={`players (up to ${t.players_per_team})`}
              />
            </>
          ) : (
            <Text style={styles.muted}>One spot for you.</Text>
          )}
          <PrimaryButton
            title={t.entry_fee === 0 ? "Register for free" : `Pay ${formatRupees(t.entry_fee)} & register`}
            onPress={register}
          />
          {t.entry_fee > 0 ? (
            <Text style={styles.muted}>
              You can withdraw until 24 hours before the start; 20% of the entry fee is kept as a cancellation fee.
            </Text>
          ) : null}
        </Appear>
      ) : !entry && !isOrganiser && !cancelled ? (
        <Appear index={5}>
          <Text style={styles.note}>
            {started
              ? "Registration has closed."
              : left === 0
                ? "This tournament is full."
                : !session
                  ? "Log in as a player to register."
                  : profile?.role === "owner"
                    ? "Only player accounts can register."
                    : ""}
          </Text>
          {!session && !started && left > 0 ? (
            <PrimaryButton title="Log in" onPress={() => router.push("/login")} />
          ) : null}
        </Appear>
      ) : null}

      {/* Organiser: who registered, and cancel. */}
      {isOrganiser ? (
        <Appear index={5} style={styles.card}>
          <Text style={styles.cardTitle}>
            Registrations{" "}
            <Text style={styles.muted}>
              ({t.spots_taken}/{t.total_spots})
            </Text>
          </Text>
          {!registrations ? (
            <ActivityIndicator color={colors.accent} />
          ) : registrations.length === 0 ? (
            <Text style={styles.muted}>Nobody yet. Players who have played at your turf were notified.</Text>
          ) : (
            registrations.map((r, i) => (
              <Animated.View key={r.id} entering={FadeIn.delay(i * 40).duration(250)} style={styles.regRow}>
                <Text style={styles.regNo}>{i + 1}</Text>
                <View style={styles.flex1}>
                  <Text style={[styles.regName, r.status === "cancelled" && styles.struck]}>
                    {r.team_name ? `Team ${r.team_name}` : r.full_name}
                  </Text>
                  <Text style={styles.muted}>
                    {r.team_name ? `${r.full_name} · ` : ""}@{r.username ?? "player"} · {r.players}{" "}
                    {r.players === 1 ? "player" : "players"}
                  </Text>
                </View>
                <Text style={styles.regAmount}>
                  {r.status === "cancelled" ? "Refunded" : r.amount === 0 ? "Free" : formatRupees(r.amount)}
                </Text>
              </Animated.View>
            ))
          )}

          {!cancelled && !started ? (
            confirmCancel ? (
              <Animated.View entering={FadeIn.duration(200)} style={styles.confirmBox}>
                <Text style={styles.confirmText}>
                  Cancel this tournament? Everyone who registered is refunded and notified, and the hours open up
                  for normal bookings.
                </Text>
                <View style={styles.confirmRow}>
                  <View style={styles.flex1}>
                    <PrimaryButton title="Keep it" variant="outline" onPress={() => setConfirmCancel(false)} />
                  </View>
                  <View style={styles.flex1}>
                    <PrimaryButton title="Yes, cancel" onPress={handleCancel} loading={cancelling} />
                  </View>
                </View>
              </Animated.View>
            ) : (
              <PressableScale style={styles.cancelLink} onPress={() => setConfirmCancel(true)}>
                <MaterialCommunityIcons name="close-circle-outline" size={18} color={colors.danger} />
                <Text style={styles.cancelText}>Cancel tournament</Text>
              </PressableScale>
            )
          ) : null}
        </Appear>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}
    </FormScreen>
  );
}

function Stat({ value, label, highlight }: { value: string; label: string; highlight?: boolean }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, highlight && styles.statHighlight]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  centre: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  flex1: {
    flex: 1,
  },
  posterBox: {
    borderRadius: radius.lg,
    overflow: "hidden",
  },
  section: {
    gap: spacing.xs,
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  sportTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  sportText: {
    color: colors.accent,
    fontSize: fontSize.sm,
    fontWeight: "800",
  },
  hot: {
    color: "#FF5C8A",
    fontSize: fontSize.sm,
    fontWeight: "900",
  },
  title: {
    color: colors.text,
    fontSize: fontSize.xxl,
    fontWeight: "900",
  },
  when: {
    color: colors.accent,
    fontSize: fontSize.lg,
    fontWeight: "700",
  },
  turfLink: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  muted: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "400",
  },
  note: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    textAlign: "center",
    marginBottom: spacing.sm,
  },
  cancelledBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.dangerSurface,
    borderColor: colors.danger,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  cancelledText: {
    flex: 1,
    color: colors.danger,
    fontSize: fontSize.md,
    fontWeight: "700",
  },
  stats: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  stat: {
    flex: 1,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  statValue: {
    color: colors.text,
    fontSize: fontSize.xxl,
    fontWeight: "900",
  },
  statHighlight: {
    color: colors.accent,
  },
  statLabel: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  prize: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.accent,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  prizeLabel: {
    color: colors.onAccent,
    fontSize: fontSize.sm,
    fontWeight: "900",
    letterSpacing: 1.5,
    opacity: 0.7,
  },
  prizeText: {
    color: colors.onAccent,
    fontSize: fontSize.lg,
    fontWeight: "900",
  },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardTitle: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "900",
  },
  rules: {
    color: colors.text,
    fontSize: fontSize.md,
    lineHeight: 21,
  },
  navigate: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: spacing.md,
  },
  navigateText: {
    color: colors.onAccent,
    fontSize: fontSize.lg,
    fontWeight: "900",
  },
  ticket: {
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.accentSurface,
    borderColor: colors.accent,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  ticketMenu: {
    position: "absolute",
    top: spacing.sm,
    right: spacing.md,
    zIndex: 1,
  },
  ticketKicker: {
    color: colors.accent,
    fontSize: fontSize.sm,
    fontWeight: "900",
    letterSpacing: 2,
  },
  ticketTitle: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "900",
  },
  crestButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    marginTop: spacing.sm,
  },
  crestText: {
    color: colors.onAccent,
    fontSize: fontSize.md,
    fontWeight: "900",
  },
  regRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  regNo: {
    color: colors.accent,
    fontSize: fontSize.lg,
    fontWeight: "900",
    width: 24,
  },
  regName: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  struck: {
    textDecorationLine: "line-through",
    color: colors.textMuted,
  },
  regAmount: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "900",
  },
  confirmBox: {
    gap: spacing.md,
  },
  confirmText: {
    color: colors.text,
    fontSize: fontSize.md,
  },
  confirmRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  cancelLink: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    paddingVertical: spacing.sm,
  },
  cancelText: {
    color: colors.danger,
    fontSize: fontSize.md,
    fontWeight: "700",
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.md,
    textAlign: "center",
  },
});
