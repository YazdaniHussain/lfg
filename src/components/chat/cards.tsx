import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, LinearTransition } from "react-native-reanimated";

import { PressableScale } from "@/components/pressable-scale";
import { SPORT_ICONS } from "@/constants/sports";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { fetchBookingPreview, type BookingPreview } from "@/lib/games";
import { buzzSuccess, tapLight } from "@/lib/haptics";
import { cancelHuddle, fetchHuddle, lockHuddle, useLiveHuddle, voteHuddle, type Huddle } from "@/lib/huddle";
import { formatRupees } from "@/lib/pricing";
import { formatDay, formatTimeRange } from "@/lib/time";
import { fetchTournament, spotsLeft, type Tournament } from "@/lib/tournaments";

// ---------- a shared booking pass: friends can join it with the code ----------
export function BookingCard({ code }: { code: string }) {
  const [b, setB] = useState<BookingPreview | null | undefined>(undefined);
  useEffect(() => {
    fetchBookingPreview(code)
      .then(setB)
      .catch(() => setB(null));
  }, [code]);

  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <MaterialCommunityIcons name="ticket-confirmation" size={18} color={colors.accent} />
        <Text style={styles.kicker}>BOOKING PASS</Text>
      </View>
      {b === undefined ? (
        <ActivityIndicator color={colors.accent} />
      ) : !b || b.status !== "confirmed" ? (
        <Text style={styles.muted}>This booking isn&apos;t available any more.</Text>
      ) : (
        <>
          <Text style={styles.title} numberOfLines={1}>
            {b.turf_name}
          </Text>
          <Text style={styles.line}>
            {formatDay(b.starts_at)} · {formatTimeRange(b.starts_at, b.ends_at)}
          </Text>
          <Text style={styles.code}>{code}</Text>
          <Text style={styles.muted}>
            {b.joined} of {b.players} on LFG{b.payer ? ` · booked by ${b.payer}` : ""}
          </Text>
          {b.i_am_in ? (
            <Text style={styles.done}>✓ You&apos;re in this booking</Text>
          ) : (
            <PressableScale style={styles.button} onPress={() => router.push({ pathname: "/claim/[code]", params: { code } })}>
              <Text style={styles.buttonText}>Join with code</Text>
            </PressableScale>
          )}
        </>
      )}
    </View>
  );
}

// ---------- a tournament invite ----------
export function TournamentCardMessage({ id }: { id: string }) {
  const [t, setT] = useState<Tournament | null | undefined>(undefined);
  useEffect(() => {
    fetchTournament(id)
      .then(setT)
      .catch(() => setT(null));
  }, [id]);

  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <MaterialCommunityIcons name="trophy" size={18} color={colors.accent} />
        <Text style={styles.kicker}>TOURNAMENT</Text>
      </View>
      {t === undefined ? (
        <ActivityIndicator color={colors.accent} />
      ) : !t || t.status === "cancelled" ? (
        <Text style={styles.muted}>This tournament isn&apos;t available any more.</Text>
      ) : (
        <>
          <Text style={styles.title} numberOfLines={1}>
            {t.title}
          </Text>
          <Text style={styles.line}>
            {formatDay(t.starts_at)} · {formatTimeRange(t.starts_at, t.ends_at)}
          </Text>
          <Text style={styles.muted} numberOfLines={1}>
            {t.turf.name} · {spotsLeft(t)} {t.unit === "team" ? "team" : ""} spots left · {formatRupees(t.entry_fee)}
          </Text>
          <PressableScale style={styles.button} onPress={() => router.push({ pathname: "/tournament/[id]", params: { id } })}>
            <Text style={styles.buttonText}>View tournament</Text>
          </PressableScale>
        </>
      )}
    </View>
  );
}

// ---------- Huddle: the live "who's in?" card ----------
export function HuddleCard({ id }: { id: string }) {
  const [h, setH] = useState<Huddle | null | undefined>(undefined);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    fetchHuddle(id)
      .then(setH)
      .catch(() => setH(null));
  }, [id]);
  useEffect(load, [load]);
  useLiveHuddle(id, h?.slot_id, load);

  async function act(what: string, fn: () => Promise<unknown>) {
    setBusy(what);
    setError(null);
    try {
      await fn();
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  if (h === undefined) {
    return (
      <View style={styles.card}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }
  if (!h) {
    return (
      <View style={styles.card}>
        <Text style={styles.muted}>This huddle isn&apos;t available.</Text>
      </View>
    );
  }

  const inCount = h.going.length;
  const full = Math.min(inCount, h.need);
  const each = h.price_per_person;

  return (
    <Animated.View layout={LinearTransition.duration(220)} style={[styles.card, styles.huddle]}>
      <View style={styles.cardHead}>
        <MaterialCommunityIcons name={SPORT_ICONS[h.sport] ?? "soccer"} size={18} color={colors.accent} />
        <Text style={styles.kicker}>HUDDLE · WHO&apos;S IN?</Text>
      </View>
      <Text style={styles.title} numberOfLines={1}>
        {h.turf_name}
      </Text>
      <Text style={styles.line}>
        {formatDay(h.starts_at)} · {formatTimeRange(h.starts_at, h.ends_at)}
      </Text>

      {/* the fill bar: one dot per player needed */}
      <View style={styles.dots}>
        {Array.from({ length: h.need }, (_, i) => (
          <Animated.View key={i} entering={FadeIn.duration(200)} style={[styles.dot, i < full && styles.dotOn]} />
        ))}
      </View>
      <Text style={styles.count}>
        {inCount} / {h.need} IN · {formatRupees(each)} each
      </Text>
      {h.going.length ? <Text style={styles.names}>✅ {h.going.join("  ")}</Text> : null}
      {h.not_going.length ? <Text style={styles.namesOut}>✖ {h.not_going.join("  ")}</Text> : null}

      {h.status === "cancelled" ? (
        <Text style={styles.muted}>This huddle was cancelled.</Text>
      ) : h.status === "locked" ? (
        h.i_paid ? (
          <Text style={styles.done}>✓ Booked. You&apos;re playing!</Text>
        ) : h.my_vote ? (
          <PressableScale style={styles.button} onPress={() => router.push({ pathname: "/join/[slotId]", params: { slotId: h.slot_id } })}>
            <Text style={styles.buttonText}>Pay your spot · {formatRupees(each)}</Text>
          </PressableScale>
        ) : (
          <Text style={styles.muted}>Locked and booked by {h.creator}.</Text>
        )
      ) : !h.slot_free ? (
        <Text style={styles.warn}>That hour got taken. {h.i_am_creator ? "Start a new huddle for another time." : ""}</Text>
      ) : (
        <>
          <View style={styles.voteRow}>
            <PressableScale
              style={[styles.vote, h.my_vote === true && styles.voteIn]}
              onPress={() => {
                tapLight();
                act("in", () => voteHuddle(id, true));
              }}
              disabled={busy !== null}
            >
              <Text style={[styles.voteText, h.my_vote === true && styles.voteTextOn]}>✓ I&apos;m in</Text>
            </PressableScale>
            <PressableScale
              style={[styles.vote, h.my_vote === false && styles.voteOut]}
              onPress={() => {
                tapLight();
                act("out", () => voteHuddle(id, false));
              }}
              disabled={busy !== null}
            >
              <Text style={[styles.voteText, h.my_vote === false && styles.voteTextOn]}>✕ Can&apos;t come</Text>
            </PressableScale>
          </View>
          {h.i_am_creator ? (
            <View style={styles.voteRow}>
              <PressableScale
                style={[styles.button, styles.flex1]}
                disabled={busy !== null}
                onPress={() =>
                  act("lock", async () => {
                    await lockHuddle(id);
                    buzzSuccess();
                  })
                }
              >
                {busy === "lock" ? (
                  <ActivityIndicator color={colors.onAccent} />
                ) : (
                  <Text style={styles.buttonText}>🔒 Lock & book my spot</Text>
                )}
              </PressableScale>
              <PressableScale style={styles.ghost} disabled={busy !== null} onPress={() => act("cancel", () => cancelHuddle(id))}>
                <Text style={styles.ghostText}>Cancel huddle</Text>
              </PressableScale>
            </View>
          ) : null}
        </>
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 250,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: 4,
  },
  huddle: {
    borderColor: colors.accent,
    borderWidth: 1.5,
  },
  cardHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    marginBottom: 2,
  },
  kicker: {
    color: colors.accent,
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1.5,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "900",
  },
  line: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
  code: {
    color: colors.accent,
    fontSize: fontSize.xl,
    fontWeight: "900",
    letterSpacing: 2,
    marginVertical: 2,
  },
  muted: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  done: {
    color: colors.accent,
    fontSize: fontSize.sm,
    fontWeight: "800",
    marginTop: spacing.xs,
  },
  warn: {
    color: colors.danger,
    fontSize: fontSize.sm,
    fontWeight: "700",
    marginTop: spacing.xs,
  },
  button: {
    marginTop: spacing.sm,
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: spacing.sm,
    alignItems: "center",
  },
  buttonText: {
    color: colors.onAccent,
    fontSize: fontSize.sm,
    fontWeight: "900",
  },
  dots: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
    marginTop: spacing.xs,
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: colors.accent,
  },
  dotOn: {
    backgroundColor: colors.accent,
  },
  count: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "900",
  },
  names: {
    color: colors.text,
    fontSize: 12,
  },
  namesOut: {
    color: colors.textMuted,
    fontSize: 12,
  },
  voteRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.sm,
    alignItems: "center",
  },
  vote: {
    flex: 1,
    alignItems: "center",
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  voteIn: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  voteOut: {
    backgroundColor: colors.danger,
    borderColor: colors.danger,
  },
  voteText: {
    color: colors.text,
    fontWeight: "900",
    fontSize: fontSize.md,
  },
  voteTextOn: {
    color: colors.onAccent,
  },
  flex1: {
    flex: 1,
    marginTop: 0,
  },
  ghost: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  ghostText: {
    color: colors.textMuted,
    fontWeight: "800",
    fontSize: fontSize.sm,
  },
  error: {
    color: colors.danger,
    fontSize: 12,
    marginTop: spacing.xs,
  },
});
