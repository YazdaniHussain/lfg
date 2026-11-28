import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, Text } from "react-native";
import Animated, { Easing, FadeIn, FadeOut, LinearTransition, ZoomIn } from "react-native-reanimated";

import { Appear } from "@/components/appear";
import { FormScreen } from "@/components/form/form-screen";
import { PrimaryButton } from "@/components/form/primary-button";
import { TextField } from "@/components/form/text-field";
import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { fetchTurfFollow } from "@/lib/follows";
import { createTurfPost, MAX_POST_PHOTOS, MAX_POST_TEXT, type LocalPhoto } from "@/lib/posts";

// Owner: post an update on a turf (text and/or up to 4 photos). The turf's
// followers get a notification.
export default function PostUpdateScreen() {
  const { turfId } = useLocalSearchParams<{ turfId: string }>();
  const { session } = useAuth();
  const [body, setBody] = useState("");
  const [photos, setPhotos] = useState<LocalPhoto[]>([]);
  const [followers, setFollowers] = useState<number | null>(null);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchTurfFollow(turfId)
      .then((f) => setFollowers(f.followers))
      .catch(() => setFollowers(null));
  }, [turfId]);

  async function addPhotos() {
    setError(null);
    const room = MAX_POST_PHOTOS - photos.length;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: room > 1,
      selectionLimit: room,
      quality: 0.7,
    });
    if (result.canceled) return;
    setPhotos((list) => [...list, ...result.assets.slice(0, room).map((a) => ({ uri: a.uri, mimeType: a.mimeType }))]);
  }

  async function post() {
    if (!session) return;
    if (!body.trim() && photos.length === 0) {
      setError("Write something or add a photo.");
      return;
    }
    setPosting(true);
    setError(null);
    try {
      await createTurfPost({ ownerId: session.user.id, turfId, body, photos });
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't post the update.");
      setPosting(false);
    }
  }

  return (
    <FormScreen contentStyle={styles.content}>
      <Appear index={0}>
        <TextField
          label={`What's new? (${body.length}/${MAX_POST_TEXT})`}
          value={body}
          onChangeText={setBody}
          placeholder="New floodlights, a weekend offer, monsoon timings..."
          multiline
          maxLength={MAX_POST_TEXT}
          style={styles.input}
        />
      </Appear>

      <Appear index={1} style={styles.section}>
        <Text style={styles.label}>
          Photos ({photos.length}/{MAX_POST_PHOTOS})
        </Text>
        <Animated.View layout={LinearTransition.duration(220)} style={styles.photoRow}>
          {photos.map((p, i) => (
            <Animated.View
              key={`${p.uri}-${i}`}
              entering={ZoomIn.duration(220).easing(Easing.out(Easing.cubic))}
              exiting={FadeOut.duration(150)}
              layout={LinearTransition.duration(220)}
              style={styles.photoBox}
            >
              <Image source={{ uri: p.uri }} style={styles.photo} contentFit="cover" />
              <PressableScale
                style={styles.remove}
                onPress={() => setPhotos((list) => list.filter((_, j) => j !== i))}
                accessibilityLabel="Remove photo"
              >
                <MaterialCommunityIcons name="close" size={14} color={colors.text} />
              </PressableScale>
            </Animated.View>
          ))}
          {photos.length < MAX_POST_PHOTOS ? (
            <PressableScale style={[styles.photoBox, styles.addPhoto]} onPress={addPhotos}>
              <MaterialCommunityIcons name="camera-plus-outline" size={24} color={colors.accent} />
              <Text style={styles.addText}>Add</Text>
            </PressableScale>
          ) : null}
        </Animated.View>
      </Appear>

      {followers !== null ? (
        <Animated.Text entering={FadeIn.duration(250)} style={styles.note}>
          {followers > 0
            ? `${followers} ${followers === 1 ? "follower gets" : "followers get"} a notification.`
            : "Nobody follows this turf yet. Players will see the update on the turf page."}
        </Animated.Text>
      ) : null}

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <Appear index={2}>
        <PrimaryButton title="Post update" onPress={post} loading={posting} />
      </Appear>
    </FormScreen>
  );
}

const PHOTO = 74;

const styles = StyleSheet.create({
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  input: {
    minHeight: 120,
    textAlignVertical: "top",
  },
  section: {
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
  note: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.md,
    textAlign: "center",
  },
});
