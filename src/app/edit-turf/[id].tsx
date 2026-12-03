import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, FadeIn, FadeOut, LinearTransition, ZoomIn } from "react-native-reanimated";

import { Appear } from "@/components/appear";
import { FormScreen } from "@/components/form/form-screen";
import { PrimaryButton } from "@/components/form/primary-button";
import { TextField } from "@/components/form/text-field";
import { SportRulesEditor } from "@/components/owner/sport-rules-editor";
import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { fetchTurfEditable, saveTurfEdits, type EditPhoto } from "@/lib/owner";
import { draftsToRules, fetchTurfSports, ruleFor, saveTurfSports, turfLevelFrom, type RuleDrafts } from "@/lib/sport-rules";
import { mediaUrl, type Sport } from "@/lib/turfs";

const MAX_PHOTOS = 3;
const onlyDigits = (t: string) => t.replace(/\D/g, "");

// Owner: change prices, players per sport and photos any time. Bookings already made
// keep the price they paid; new bookings use the new prices.
export default function EditTurfScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();

  const [loading, setLoading] = useState(true);
  const [sports, setSports] = useState<Sport[]>([]);
  const [drafts, setDrafts] = useState<RuleDrafts>({}); // 063: players + price per sport
  const [pricePerHour, setPricePerHour] = useState("");
  const [photos, setPhotos] = useState<EditPhoto[]>([]);
  const [originalPaths, setOriginalPaths] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([fetchTurfEditable(id), fetchTurfSports(id).catch(() => [])])
      .then(([t, rules]) => {
        setSports(t.sports);
        // each sport's saved rule (or the turf's own numbers within that sport's limit)
        const start: RuleDrafts = {};
        for (const sp of t.sports) {
          const r = ruleFor({ ...t, turf_sports: rules }, sp);
          start[sp] = { max: String(r.max_players), pp: String(r.price_per_person) };
        }
        setDrafts(start);
        setPricePerHour(String(t.price_per_hour));
        setPhotos(t.photo_paths.map((p) => ({ saved: p })));
        setOriginalPaths(t.photo_paths);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  async function addPhotos() {
    setError(null);
    const room = MAX_PHOTOS - photos.length;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: room > 1,
      selectionLimit: room,
      quality: 0.7,
    });
    if (result.canceled) return;
    const picked: EditPhoto[] = result.assets.slice(0, room).map((a) => ({
      key: a.uri,
      picked: { uri: a.uri, mimeType: a.mimeType, size: a.fileSize, name: a.fileName },
    }));
    setPhotos((list) => [...list, ...picked]);
  }

  // The same checks as the database, so most mistakes show before saving.
  function problem(): string | null {
    const ph = Number(pricePerHour);
    if (!Number.isInteger(ph) || ph < 1 || ph > 50000) return "Price per hour must be ₹1 to ₹50,000.";
    const rules = draftsToRules(sports, drafts, ph);
    if ("error" in rules) return rules.error;
    if (photos.length < 1) return "Keep at least 1 photo of the turf.";
    return null;
  }

  async function save() {
    if (!session) return;
    const found = problem();
    if (found) {
      setError(found);
      return;
    }
    const checked = draftsToRules(sports, drafts, Number(pricePerHour));
    if ("error" in checked) return;
    const level = turfLevelFrom(checked.rules); // the turf's own numbers (largest limit, lowest price)
    setSaving(true);
    setError(null);
    try {
      // the rules per sport first (checked against the new hourly price), then the rest
      await saveTurfSports(id, checked.rules, Number(pricePerHour));
      await saveTurfEdits({
        ownerId: session.user.id,
        turfId: id,
        maxPlayers: level.maxPlayers,
        pricePerPerson: level.pricePerPerson,
        pricePerHour: Number(pricePerHour),
        photos,
        originalPaths,
      });
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save your changes.");
      setSaving(false);
    }
  }

  if (loading) {
    return <ActivityIndicator style={styles.centre} size="large" color={colors.accent} />;
  }

  return (
    <FormScreen contentStyle={styles.content}>
      <Appear index={0} style={styles.section}>
        <Text style={styles.heading}>Prices</Text>
        <TextField
          label="₹ per hour (whole turf, any sport)"
          icon="cash"
          value={pricePerHour}
          onChangeText={(t) => setPricePerHour(onlyDigits(t))}
          keyboardType="number-pad"
        />
        {/* 063: per sport: how many play at once + price per person */}
        <SportRulesEditor sports={sports} drafts={drafts} pricePerHour={Number(pricePerHour) || 0} onChange={setDrafts} />
        <Text style={styles.note}>Bookings already made keep the price they paid. New bookings use these prices.</Text>
      </Appear>

      <Appear index={1} style={styles.section}>
        <Text style={styles.heading}>
          Photos{" "}
          <Text style={styles.count}>
            ({photos.length}/{MAX_PHOTOS})
          </Text>
        </Text>
        <Animated.View layout={LinearTransition.duration(220)} style={styles.photoRow}>
          {photos.map((p) => {
            const key = "saved" in p ? p.saved : p.key;
            const uri = "saved" in p ? mediaUrl(p.saved) : p.picked.uri;
            return (
              <Animated.View
                key={key}
                entering={ZoomIn.duration(220).easing(Easing.out(Easing.cubic))}
                exiting={FadeOut.duration(150)}
                layout={LinearTransition.duration(220)}
                style={styles.photoBox}
              >
                <Image source={{ uri }} style={styles.photo} contentFit="cover" />
                {"picked" in p ? (
                  <View style={styles.newTag}>
                    <Text style={styles.newTagText}>NEW</Text>
                  </View>
                ) : null}
                <PressableScale
                  style={styles.remove}
                  onPress={() => setPhotos((list) => list.filter((x) => x !== p))}
                  accessibilityLabel="Remove photo"
                >
                  <MaterialCommunityIcons name="close" size={14} color={colors.text} />
                </PressableScale>
              </Animated.View>
            );
          })}
          {photos.length < MAX_PHOTOS ? (
            <PressableScale style={[styles.photoBox, styles.addPhoto]} onPress={addPhotos}>
              <MaterialCommunityIcons name="camera-plus-outline" size={26} color={colors.accent} />
              <Text style={styles.addText}>Add</Text>
            </PressableScale>
          ) : null}
        </Animated.View>
        <Text style={styles.note}>New photos upload when you tap Save. Removed ones are deleted after saving.</Text>
      </Appear>

      {error ? (
        <Animated.Text entering={FadeIn.duration(200)} style={styles.error}>
          {error}
        </Animated.Text>
      ) : null}

      <Appear index={2}>
        <PrimaryButton title="Save changes" onPress={save} loading={saving} />
      </Appear>
    </FormScreen>
  );
}

const PHOTO = 96;

const styles = StyleSheet.create({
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
  },
  section: {
    gap: spacing.md,
  },
  heading: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "800",
  },
  count: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    fontWeight: "600",
  },
  row: {
    flexDirection: "row",
    gap: spacing.md,
  },
  half: {
    flex: 1,
  },
  note: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  photoRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  photoBox: {
    width: PHOTO,
    height: PHOTO,
    borderRadius: radius.md,
    overflow: "hidden",
    backgroundColor: colors.card,
  },
  photo: {
    width: "100%",
    height: "100%",
  },
  newTag: {
    position: "absolute",
    left: 4,
    bottom: 4,
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  newTagText: {
    color: colors.onAccent,
    fontSize: 10,
    fontWeight: "900",
  },
  remove: {
    position: "absolute",
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: radius.pill,
    backgroundColor: "rgba(0,0,0,0.7)",
    alignItems: "center",
    justifyContent: "center",
  },
  addPhoto: {
    borderColor: colors.accent,
    borderWidth: 1,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  addText: {
    color: colors.accent,
    fontSize: fontSize.sm,
    fontWeight: "800",
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.md,
    textAlign: "center",
  },
});
