import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, FadeIn, FadeOut, LinearTransition, ZoomIn } from "react-native-reanimated";

import { Appear } from "@/components/appear";
import { SuccessBurst } from "@/components/booking/success-burst";
import { PrimaryButton } from "@/components/form/primary-button";
import { TextField } from "@/components/form/text-field";
import { PressableScale } from "@/components/pressable-scale";
import { RequirePlayer } from "@/components/require-player";
import { StarPicker } from "@/components/reviews/star-picker";
import { Stars } from "@/components/stars";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { fetchMyGame, groupOf, type MyGame } from "@/lib/games";
import {
  fetchMyReview,
  MAX_REVIEW_PHOTOS,
  MAX_REVIEW_TEXT,
  postReview,
  type LocalPhoto,
  type MyReview,
} from "@/lib/reviews";
import { formatDay, formatTimeRange } from "@/lib/time";

export default function ReviewScreen() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  return (
    <RequirePlayer action="rate a turf">
      <Review bookingId={bookingId} />
    </RequirePlayer>
  );
}

function Review({ bookingId }: { bookingId: string }) {
  const { session } = useAuth();
  const [game, setGame] = useState<MyGame | null>(null);
  const [existing, setExisting] = useState<MyReview | null>(null);
  const [loading, setLoading] = useState(true);

  const [stars, setStars] = useState(0);
  const [body, setBody] = useState("");
  const [photos, setPhotos] = useState<LocalPhoto[]>([]);
  const [posting, setPosting] = useState(false);
  const [posted, setPosted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([fetchMyGame(bookingId), fetchMyReview(bookingId)])
      .then(([g, r]) => {
        setGame(g);
        setExisting(r);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [bookingId]);

  async function addPhotos() {
    setError(null);
    const room = MAX_REVIEW_PHOTOS - photos.length;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: room > 1,
      selectionLimit: room,
      quality: 0.7,
    });
    if (result.canceled) return;
    const picked = result.assets.slice(0, room).map((a) => ({ uri: a.uri, mimeType: a.mimeType }));
    setPhotos((list) => [...list, ...picked]);
  }

  async function post() {
    if (!session || stars === 0) return;
    setPosting(true);
    setError(null);
    try {
      await postReview({ userId: session.user.id, bookingId, stars, body, photos });
      setPosted(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't post your review.");
    } finally {
      setPosting(false);
    }
  }

  if (loading) {
    return <ActivityIndicator style={styles.centre} size="large" color={colors.accent} />;
  }
  if (!game?.slot) {
    return (
      <View style={styles.centre}>
        <Text style={styles.muted}>{error ?? "This game isn't available."}</Text>
      </View>
    );
  }
  const turf = game.slot.turf;

  // Only after the game, and only once.
  if (existing || groupOf(game) !== "past") {
    return (
      <View style={styles.centre}>
        <MaterialCommunityIcons name={existing ? "star-check" : "clock-outline"} size={56} color={colors.accent} />
        <Text style={styles.title}>{existing ? "You already rated this game" : "Rate it after you play"}</Text>
        {existing ? <Stars value={existing.stars} size={24} /> : null}
        <Text style={styles.muted}>
          {existing ? "You can remove its comment, photos or the whole review from the booking pass." : "Reviews open once the game is over."}
        </Text>
      </View>
    );
  }

  if (posted) {
    return (
      <View style={styles.centre}>
        <SuccessBurst />
        <Animated.Text entering={FadeIn.delay(250).duration(300)} style={styles.title}>
          Thanks for rating!
        </Animated.Text>
        <Animated.View entering={FadeIn.delay(350).duration(300)} style={styles.centreText}>
          <Stars value={stars} size={22} />
          <Text style={styles.muted}>
            {photos.length > 0
              ? `Your review and ${photos.length === 1 ? "photo are" : "photos are"} now on ${turf.name} and your profile.`
              : `Your review is now on ${turf.name}.`}
          </Text>
        </Animated.View>
        <Animated.View entering={FadeIn.delay(450).duration(300)} style={styles.doneButtons}>
          <PrimaryButton
            title="See it on the turf page"
            onPress={() => router.replace({ pathname: "/turf/[id]", params: { id: turf.id } })}
          />
          <PrimaryButton title="Done" variant="outline" onPress={() => router.back()} />
        </Animated.View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Appear index={0} style={styles.head}>
          <Text style={styles.kicker}>HOW WAS IT?</Text>
          <Text style={styles.title}>{turf.name}</Text>
          <Text style={styles.muted}>
            {formatDay(game.slot.starts_at)} · {formatTimeRange(game.slot.starts_at, game.slot.ends_at)}
          </Text>
        </Appear>

        <Appear index={1}>
          <StarPicker value={stars} onChange={setStars} />
        </Appear>

        <Appear index={2}>
          <TextField
            label="Tell other players (optional)"
            value={body}
            onChangeText={setBody}
            placeholder="Grass, lights, parking, staff..."
            multiline
            maxLength={MAX_REVIEW_TEXT}
            style={styles.bodyInput}
            hint={`${body.length}/${MAX_REVIEW_TEXT}`}
          />
        </Appear>

        {/* Photos: up to 3, shown on the turf page and your profile. */}
        <Appear index={3} style={styles.photoSection}>
          <Text style={styles.label}>Photos (optional, up to {MAX_REVIEW_PHOTOS})</Text>
          <Animated.View layout={LinearTransition.duration(220)} style={styles.photoRow}>
            {photos.map((p, i) => (
              <Animated.View
                key={p.uri}
                entering={ZoomIn.duration(220).easing(Easing.out(Easing.cubic))}
                exiting={FadeOut.duration(150)}
                layout={LinearTransition.duration(220)}
                style={styles.photoBox}
              >
                <Image source={{ uri: p.uri }} style={styles.photo} contentFit="cover" />
                <PressableScale
                  style={styles.removePhoto}
                  onPress={() => setPhotos((list) => list.filter((_, j) => j !== i))}
                  accessibilityLabel="Remove photo"
                >
                  <MaterialCommunityIcons name="close" size={14} color={colors.text} />
                </PressableScale>
              </Animated.View>
            ))}
            {photos.length < MAX_REVIEW_PHOTOS ? (
              <PressableScale style={[styles.photoBox, styles.addPhoto]} onPress={addPhotos}>
                <MaterialCommunityIcons name="camera-plus-outline" size={26} color={colors.accent} />
                <Text style={styles.addPhotoText}>Add</Text>
              </PressableScale>
            ) : null}
          </Animated.View>
          <Text style={styles.small}>Everyone can see review photos. Only add photos of the turf and your game.</Text>
        </Appear>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Appear index={4}>
          <PrimaryButton
            title={stars === 0 ? "Pick your stars first" : "Post review"}
            onPress={post}
            loading={posting}
            disabled={stars === 0}
          />
        </Appear>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const PHOTO = 92;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.xl,
    gap: spacing.xl,
  },
  centre: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
    gap: spacing.md,
  },
  centreText: {
    alignItems: "center",
    gap: spacing.sm,
  },
  doneButtons: {
    alignSelf: "stretch",
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  head: {
    alignItems: "center",
    gap: spacing.xs,
  },
  kicker: {
    color: colors.accent,
    fontSize: fontSize.sm,
    fontWeight: "900",
    letterSpacing: 2,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.xxl,
    fontWeight: "900",
    textAlign: "center",
  },
  muted: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    textAlign: "center",
  },
  bodyInput: {
    minHeight: 90,
    textAlignVertical: "top",
  },
  photoSection: {
    gap: spacing.sm,
  },
  label: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "700",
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
  },
  photo: {
    width: "100%",
    height: "100%",
  },
  removePhoto: {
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
  addPhotoText: {
    color: colors.accent,
    fontSize: fontSize.sm,
    fontWeight: "800",
  },
  small: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.md,
    textAlign: "center",
  },
});
