import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { Avatar } from "@/components/avatar";
import { DateChips } from "@/components/date-chips";
import { PrimaryButton } from "@/components/form/primary-button";
import { PressableScale } from "@/components/pressable-scale";
import { SPORT_ICONS } from "@/constants/sports";
import { colors, fontSize, noFocusRing, radius, spacing } from "@/constants/theme";
import { fetchChats, sendChatMessage, type ChatSummary } from "@/lib/chat";
import { buzzSuccess } from "@/lib/haptics";
import { createHuddle } from "@/lib/huddle";
import { formatRupees, playersNeeded } from "@/lib/pricing";
import { fetchSlotsForDay, slotStatus, type Slot } from "@/lib/slots";
import { formatClock, nextDays, type DayOption } from "@/lib/time";
import { fetchActiveTurfs, type TurfListItem } from "@/lib/turfs";

// Start a Huddle: pick a turf, a day and a FREE hour, how many players you
// need, and the friends to send it to. Everyone gets the same live card.
export default function NewHuddleScreen() {
  const { conv } = useLocalSearchParams<{ conv?: string }>();
  const [days] = useState(() => nextDays(14));
  const [turfs, setTurfs] = useState<TurfListItem[] | null>(null);
  const [query, setQuery] = useState("");
  const [turf, setTurf] = useState<TurfListItem | null>(null);
  const [day, setDay] = useState<DayOption>(days[0]);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [slotId, setSlotId] = useState<string | null>(null);
  const [need, setNeed] = useState(6);
  const [chats, setChats] = useState<ChatSummary[]>([]);
  const [picked, setPicked] = useState<Set<string>>(() => new Set(conv ? [conv] : []));
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchActiveTurfs()
      .then(setTurfs)
      .catch(() => setTurfs([]));
    fetchChats()
      .then((rows) => setChats(rows.filter((c) => !c.is_request && !c.blocked_by_me && !c.blocked_me)))
      .catch(() => setChats([]));
  }, []);

  // Free hours of the chosen turf + day (nobody booked, not closed, no tournament).
  useEffect(() => {
    if (!turf) return;
    let cancelled = false;
    fetchSlotsForDay(turf.id, day.startIso, day.endIso)
      .then((rows) => {
        if (cancelled) return;
        setSlots(rows.filter((s) => slotStatus(s).kind === "available"));
        setSlotId(null);
      })
      .catch(() => setSlots([]));
    return () => {
      cancelled = true;
    };
  }, [turf, day]);

  function chooseTurf(t: TurfListItem) {
    setTurf(t);
    setSlots(null);
    setNeed(Math.max(2, playersNeeded(t))); // the fair-rule number of players
  }

  const shownTurfs = useMemo(
    () => (turfs ?? []).filter((t) => t.name.toLowerCase().includes(query.trim().toLowerCase())),
    [turfs, query]
  );

  async function send() {
    if (!slotId || picked.size === 0) return;
    setSending(true);
    setError(null);
    try {
      const huddleId = await createHuddle(slotId, need);
      for (const chatId of picked) {
        await sendChatMessage(chatId, { kind: "huddle", huddle_id: huddleId });
      }
      buzzSuccess();
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't start the huddle.");
    } finally {
      setSending(false);
    }
  }

  const togglePick = (id: string) =>
    setPicked((set) => {
      const next = new Set(set);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.lead}>Pick a free hour, send it to friends, and watch who&apos;s IN. Lock it when you&apos;re ready: everyone pays only their own spot.</Text>

      {/* 1. Turf */}
      <Text style={styles.step}>1 · TURF</Text>
      {turf ? (
        <PressableScale style={[styles.turfRow, styles.turfPicked]} onPress={() => setTurf(null)}>
          <MaterialCommunityIcons name={SPORT_ICONS[turf.sports[0]]} size={22} color={colors.accent} />
          <View style={styles.flex1}>
            <Text style={styles.turfName}>{turf.name}</Text>
            <Text style={styles.muted}>{formatRupees(turf.price_per_person)} per person · tap to change</Text>
          </View>
          <MaterialCommunityIcons name="check-circle" size={22} color={colors.accent} />
        </PressableScale>
      ) : !turfs ? (
        <ActivityIndicator color={colors.accent} />
      ) : (
        <>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search turfs"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, noFocusRing]}
          />
          {shownTurfs.slice(0, 8).map((t) => (
            <PressableScale key={t.id} style={styles.turfRow} onPress={() => chooseTurf(t)}>
              <MaterialCommunityIcons name={SPORT_ICONS[t.sports[0]]} size={22} color={colors.accent} />
              <View style={styles.flex1}>
                <Text style={styles.turfName}>{t.name}</Text>
                <Text style={styles.muted}>{formatRupees(t.price_per_person)} per person</Text>
              </View>
            </PressableScale>
          ))}
        </>
      )}

      {/* 2. Day + free hour */}
      {turf ? (
        <Animated.View entering={FadeIn.duration(250)} style={styles.block}>
          <Text style={styles.step}>2 · WHEN</Text>
          <DateChips days={days} selectedKey={day.key} onSelect={setDay} />
          {!slots ? (
            <ActivityIndicator color={colors.accent} />
          ) : slots.length === 0 ? (
            <Text style={styles.muted}>No free hours this day. Try another day.</Text>
          ) : (
            <View style={styles.hours}>
              {slots.map((s) => (
                <PressableScale key={s.id} style={[styles.hour, slotId === s.id && styles.hourOn]} onPress={() => setSlotId(s.id)}>
                  <Text style={[styles.hourText, slotId === s.id && styles.hourTextOn]}>{formatClock(s.starts_at)}</Text>
                </PressableScale>
              ))}
            </View>
          )}
        </Animated.View>
      ) : null}

      {/* 3. Players needed */}
      {turf && slotId ? (
        <Animated.View entering={FadeIn.duration(250)} style={styles.block}>
          <Text style={styles.step}>3 · PLAYERS NEEDED</Text>
          <View style={styles.stepper}>
            <PressableScale style={styles.stepButton} onPress={() => setNeed((n) => Math.max(2, n - 1))}>
              <MaterialCommunityIcons name="minus" size={22} color={colors.text} />
            </PressableScale>
            <Text style={styles.needValue}>{need}</Text>
            <PressableScale style={styles.stepButton} onPress={() => setNeed((n) => Math.min(turf.max_players, n + 1))}>
              <MaterialCommunityIcons name="plus" size={22} color={colors.text} />
            </PressableScale>
          </View>
          <Text style={styles.muted}>Each player pays {formatRupees(turf.price_per_person)} when it&apos;s locked.</Text>
        </Animated.View>
      ) : null}

      {/* 4. Friends */}
      {turf && slotId ? (
        <Animated.View entering={FadeIn.duration(250)} style={styles.block}>
          <Text style={styles.step}>4 · SEND TO ({picked.size})</Text>
          {chats.length === 0 ? <Text style={styles.muted}>Start a chat with a friend first (Chats → New message).</Text> : null}
          {chats.map((c) => (
            <PressableScale key={c.id} style={[styles.friend, picked.has(c.id) && styles.friendOn]} onPress={() => togglePick(c.id)}>
              <Avatar path={c.avatar_path} name={c.title.replace(/^@/, "")} size={36} />
              <Text style={styles.friendName} numberOfLines={1}>
                {c.title}
              </Text>
              <MaterialCommunityIcons
                name={picked.has(c.id) ? "checkbox-marked-circle" : "checkbox-blank-circle-outline"}
                size={22}
                color={picked.has(c.id) ? colors.accent : colors.textMuted}
              />
            </PressableScale>
          ))}
        </Animated.View>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {turf && slotId ? (
        <PrimaryButton title={`Send huddle to ${picked.size} ${picked.size === 1 ? "chat" : "chats"}`} onPress={send} loading={sending} disabled={picked.size === 0} />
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
    gap: spacing.sm,
    paddingBottom: spacing.xxl * 2,
  },
  lead: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    marginBottom: spacing.sm,
  },
  step: {
    color: colors.accent,
    fontSize: fontSize.sm,
    fontWeight: "900",
    letterSpacing: 1.5,
    marginTop: spacing.md,
  },
  block: {
    gap: spacing.sm,
  },
  input: {
    color: colors.text,
    fontSize: fontSize.md,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  turfRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  turfPicked: {
    borderColor: colors.accent,
  },
  flex1: {
    flex: 1,
  },
  turfName: {
    color: colors.text,
    fontWeight: "800",
    fontSize: fontSize.md,
  },
  muted: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  hours: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  hour: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderColor: colors.border,
    borderWidth: 1.5,
  },
  hourOn: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  hourText: {
    color: colors.text,
    fontWeight: "700",
  },
  hourTextOn: {
    color: colors.onAccent,
    fontWeight: "900",
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.lg,
  },
  stepButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderColor: colors.border,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  needValue: {
    color: colors.text,
    fontSize: 32,
    fontWeight: "900",
    minWidth: 44,
    textAlign: "center",
  },
  friend: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.sm,
    borderRadius: radius.md,
    borderColor: colors.border,
    borderWidth: 1,
  },
  friendOn: {
    borderColor: colors.accent,
    backgroundColor: colors.accentSurface,
  },
  friendName: {
    flex: 1,
    color: colors.text,
    fontWeight: "700",
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.sm,
    textAlign: "center",
  },
});
