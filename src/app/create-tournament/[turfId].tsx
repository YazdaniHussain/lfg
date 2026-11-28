import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { Appear } from "@/components/appear";
import { SpotsStepper } from "@/components/booking/spots-stepper";
import { DateChips } from "@/components/date-chips";
import { PrimaryButton } from "@/components/form/primary-button";
import { SegmentedControl } from "@/components/form/segmented-control";
import { TextField } from "@/components/form/text-field";
import { HourStepper } from "@/components/list-turf/hour-stepper";
import { PressableScale } from "@/components/pressable-scale";
import { SportChips } from "@/components/sport-chips";
import { SPORT_LABELS } from "@/constants/sports";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { fetchTurfEditable } from "@/lib/owner";
import { formatRupees } from "@/lib/pricing";
import { nextDays, type DayOption } from "@/lib/time";
import {
  createTournament,
  KIND_COLORS,
  removePoster,
  uploadPoster,
  type TournamentKind,
  type TournamentUnit,
} from "@/lib/tournaments";
import type { Sport } from "@/lib/turfs";

const DAYS = nextDays(14); // slots exist 14 days ahead
const HOUR_MS = 3600 * 1000;

type Picked = { uri: string; mimeType?: string | null };

// Owner: announce a tournament at one of your turfs. Creating it blocks the
// turf's hours in that time (it fails if any of them is already booked).
export default function CreateTournamentScreen() {
  const { turfId } = useLocalSearchParams<{ turfId: string }>();
  const { session } = useAuth();

  const [turf, setTurf] = useState<{ name: string; sports: Sport[]; open: number; close: number } | null>(null);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<TournamentKind>("friendly");
  const [sport, setSport] = useState<Sport>("football");
  const [day, setDay] = useState<DayOption>(DAYS[1]); // tomorrow
  const [fromHour, setFromHour] = useState(16);
  const [toHour, setToHour] = useState(20);
  const [unit, setUnit] = useState<TournamentUnit>("team");
  const [totalSpots, setTotalSpots] = useState(8);
  const [playersPerTeam, setPlayersPerTeam] = useState(7);
  const [entryFee, setEntryFee] = useState("500");
  const [prize, setPrize] = useState("");
  const [rules, setRules] = useState("");
  const [poster, setPoster] = useState<Picked | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchTurfEditable(turfId)
      .then((t) => {
        setTurf({ name: t.name, sports: t.sports, open: t.open_hour, close: t.close_hour });
        setSport(t.sports[0]);
        // A sensible default inside the opening hours: the last 4 hours of the day.
        const end = t.close_hour;
        setToHour(end);
        setFromHour(Math.max(t.open_hour, end - 4));
      })
      .catch((e: Error) => setError(e.message));
  }, [turfId]);

  async function pickPoster() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
    if (!result.canceled) setPoster({ uri: result.assets[0].uri, mimeType: result.assets[0].mimeType });
  }

  async function create() {
    if (!session || !turf) return;
    const fee = Number(entryFee || "0");
    if (title.trim().length < 3) return setError("Give it a title (at least 3 characters).");
    if (!Number.isInteger(fee) || fee < 0 || fee > 50000) return setError("Entry fee must be ₹0 to ₹50,000.");

    setSaving(true);
    setError(null);
    let posterPath: string | null = null;
    try {
      if (poster) posterPath = await uploadPoster(session.user.id, poster); // uploaded only now
      const dayStart = new Date(day.startIso).getTime(); // IST midnight
      const id = await createTournament({
        turfId,
        title: title.trim(),
        kind,
        sport,
        startsAt: new Date(dayStart + fromHour * HOUR_MS).toISOString(),
        endsAt: new Date(dayStart + toHour * HOUR_MS).toISOString(),
        unit,
        totalSpots,
        playersPerTeam: unit === "team" ? playersPerTeam : 1,
        entryFee: fee,
        prize,
        rules,
        posterPath,
      });
      router.replace({ pathname: "/tournament/[id]", params: { id } });
    } catch (e) {
      if (posterPath) await removePoster(posterPath); // don't leave an unused poster behind
      setError(e instanceof Error ? e.message : "Couldn't create the tournament.");
      setSaving(false);
    }
  }

  if (!turf) {
    return (
      <View style={styles.centre}>
        {error ? <Text style={styles.error}>{error}</Text> : <ActivityIndicator size="large" color={colors.accent} />}
      </View>
    );
  }

  const hours = toHour - fromHour;
  const fee = Number(entryFee || "0");

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Appear index={0} style={styles.section}>
          <Text style={styles.kicker}>NEW TOURNAMENT AT {turf.name.toUpperCase()}</Text>
          <TextField label="Title" value={title} onChangeText={setTitle} maxLength={60} placeholder="e.g. Friday Night 7s" />
          <SegmentedControl
            label="Type"
            options={[
              { value: "practice", label: "Practice" },
              { value: "friendly", label: "Friendly" },
              { value: "serious", label: "Serious" },
            ]}
            value={kind}
            onChange={setKind}
          />
          <View style={[styles.kindStripe, { backgroundColor: KIND_COLORS[kind] }]} />
          {turf.sports.length > 1 ? (
            <SportChips
              label="Sport"
              options={turf.sports}
              selected={[sport]}
              onPress={(s) => s !== "all" && setSport(s)}
            />
          ) : (
            <Text style={styles.muted}>Sport: {SPORT_LABELS[sport]}</Text>
          )}
        </Appear>

        <Appear index={1} style={styles.section}>
          <Text style={styles.heading}>When</Text>
          <DateChips days={DAYS} selectedKey={day.key} onSelect={setDay} />
          <View style={styles.row}>
            <HourStepper
              label="Starts"
              value={fromHour}
              min={turf.open}
              max={turf.close - 1}
              onChange={(h) => {
                setFromHour(h);
                if (toHour <= h) setToHour(h + 1);
              }}
            />
            <HourStepper
              label="Ends"
              value={toHour}
              min={fromHour + 1}
              max={Math.min(turf.close, fromHour + 12)}
              onChange={setToHour}
            />
          </View>
          <Text style={styles.muted}>
            Blocks {hours} {hours === 1 ? "hour" : "hours"} of your turf. It can&apos;t overlap hours that are already
            booked.
          </Text>
        </Appear>

        <Appear index={2} style={styles.section}>
          <Text style={styles.heading}>Spots</Text>
          <SegmentedControl
            label="One spot is"
            options={[
              { value: "team", label: "A team" },
              { value: "player", label: "A player" },
            ]}
            value={unit}
            onChange={setUnit}
          />
          <SpotsStepper
            value={totalSpots}
            min={2}
            max={64}
            onChange={setTotalSpots}
            caption={unit === "team" ? "teams" : "players"}
          />
          {unit === "team" ? (
            <Animated.View entering={FadeIn.duration(200)}>
              <SpotsStepper value={playersPerTeam} min={2} max={30} onChange={setPlayersPerTeam} caption="players per team" />
            </Animated.View>
          ) : null}
          <TextField
            label={`Entry fee per ${unit} (₹, 0 = free)`}
            prefix="₹"
            value={entryFee}
            onChangeText={(t) => setEntryFee(t.replace(/\D/g, ""))}
            keyboardType="number-pad"
            maxLength={5}
            hint={fee > 0 ? `Full house: ${totalSpots} x ${formatRupees(fee)} = ${formatRupees(totalSpots * fee)}` : "Free to enter"}
          />
        </Appear>

        <Appear index={3} style={styles.section}>
          <Text style={styles.heading}>Details (optional)</Text>
          <TextField label="Prize" value={prize} onChangeText={setPrize} maxLength={100} placeholder="e.g. ₹5,000 + trophy" />
          <TextField
            label="Rules"
            value={rules}
            onChangeText={setRules}
            maxLength={1000}
            multiline
            style={styles.rulesInput}
            placeholder="Format, match length, what to bring..."
          />
          <Text style={styles.fieldLabel}>Poster</Text>
          <PressableScale style={styles.posterPick} onPress={pickPoster}>
            {poster ? (
              <Image source={{ uri: poster.uri }} style={styles.posterImage} contentFit="cover" />
            ) : (
              <>
                <MaterialCommunityIcons name="image-plus" size={30} color={colors.accent} />
                <Text style={styles.posterText}>Add a poster</Text>
              </>
            )}
          </PressableScale>
        </Appear>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Appear index={4}>
          <PrimaryButton title="Create tournament" onPress={create} loading={saving} />
        </Appear>
      </ScrollView>
    </KeyboardAvoidingView>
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
    paddingBottom: spacing.xxl,
  },
  centre: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  section: {
    gap: spacing.md,
  },
  kicker: {
    color: colors.accent,
    fontSize: fontSize.sm,
    fontWeight: "900",
    letterSpacing: 1.5,
  },
  kindStripe: {
    height: 3,
    borderRadius: radius.pill,
    marginTop: -spacing.sm,
  },
  heading: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "800",
  },
  row: {
    flexDirection: "row",
    gap: spacing.md,
  },
  muted: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  fieldLabel: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
  rulesInput: {
    minHeight: 90,
    textAlignVertical: "top",
  },
  posterPick: {
    height: 160,
    borderRadius: radius.lg,
    borderColor: colors.accent,
    borderWidth: 1,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    overflow: "hidden",
  },
  posterImage: {
    width: "100%",
    height: "100%",
  },
  posterText: {
    color: colors.accent,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.md,
    textAlign: "center",
  },
});
