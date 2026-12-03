import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, { FadeIn, LinearTransition, SlideInDown, ZoomIn, ZoomOut } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PrimaryButton } from "@/components/form/primary-button";
import { colors, fontSize, noFocusRing, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { createPost } from "@/lib/feed-posts";
import { buzzSuccess } from "@/lib/haptics";
import { supabase } from "@/lib/supabase";

const MAX_PHOTOS = 5;
type TurfPick = { id: string; name: string; address: string | null };

// New post: 1-5 photos (first = cover), a caption and, if you like, the turf
// it's from (then it also shows on that turf's page). Optional ?turf=<id>&turfName=...
export default function NewPostScreen() {
  const { session } = useAuth();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ turf?: string; turfName?: string }>(); // from a turf page: tagged already
  const [uris, setUris] = useState<string[]>([]);
  const [caption, setCaption] = useState("");
  const [turf, setTurf] = useState<TurfPick | null>(
    params.turf && params.turfName ? { id: params.turf, name: params.turfName, address: null } : null
  );
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function addPhotos() {
    const r = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 1,
      allowsMultipleSelection: true,
      selectionLimit: MAX_PHOTOS - uris.length,
    });
    if (r.canceled) return;
    setUris((list) => [...list, ...r.assets.map((a) => a.uri)].slice(0, MAX_PHOTOS));
  }

  async function share() {
    if (!session || !uris.length) return;
    setBusy(true);
    setError(null);
    try {
      const id = await createPost({ me: session.user.id, uris, caption, turfId: turf?.id ?? null });
      buzzSuccess();
      router.replace({ pathname: "/post/[id]", params: { id } });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't share your post.");
      setBusy(false);
    }
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: "New post" }} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]}
        keyboardShouldPersistTaps="handled"
      >
        {/* the photos: big cover + a small strip to add / remove / reorder */}
        {uris.length ? (
          <Animated.View entering={FadeIn.duration(250)} style={styles.cover}>
            <Image source={{ uri: uris[0] }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
          </Animated.View>
        ) : (
          <Pressable onPress={addPhotos} style={styles.pickBig} accessibilityLabel="Pick photos">
            <MaterialCommunityIcons name="image-plus" size={44} color={colors.accent} />
            <Text style={styles.pickText}>Pick up to {MAX_PHOTOS} photos</Text>
          </Pressable>
        )}
        {uris.length ? (
          <View style={styles.strip}>
            {uris.map((u, i) => (
              <Animated.View
                key={u}
                entering={ZoomIn.duration(200)}
                exiting={ZoomOut.duration(150)}
                layout={LinearTransition}
                style={styles.thumb}
              >
                <Pressable
                  onPress={() => setUris((list) => [u, ...list.filter((x) => x !== u)])}
                  style={StyleSheet.absoluteFill}
                  accessibilityLabel="Make this the cover"
                >
                  <Image source={{ uri: u }} style={StyleSheet.absoluteFill} contentFit="cover" />
                </Pressable>
                {i === 0 ? <Text style={styles.coverTag}>Cover</Text> : null}
                <Pressable
                  onPress={() => setUris((list) => list.filter((x) => x !== u))}
                  style={styles.remove}
                  hitSlop={6}
                  accessibilityLabel="Remove photo"
                >
                  <MaterialCommunityIcons name="close" size={12} color="#FFFFFF" />
                </Pressable>
              </Animated.View>
            ))}
            {uris.length < MAX_PHOTOS ? (
              <Pressable onPress={addPhotos} style={[styles.thumb, styles.addThumb]} accessibilityLabel="Add photos">
                <MaterialCommunityIcons name="plus" size={24} color={colors.accent} />
              </Pressable>
            ) : null}
          </View>
        ) : null}
        {uris.length > 1 ? <Text style={styles.hint}>Tap a photo to make it the cover.</Text> : null}

        <TextInput
          value={caption}
          onChangeText={setCaption}
          placeholder="Write a caption..."
          placeholderTextColor={colors.textMuted}
          maxLength={2000}
          multiline
          style={[styles.caption, noFocusRing]}
        />

        {/* tag a turf: one small row */}
        <Pressable onPress={() => setPicking(true)} style={styles.row}>
          <MaterialCommunityIcons name="map-marker-outline" size={20} color={turf ? colors.accent : colors.text} />
          <Text style={[styles.rowText, turf && styles.rowTextOn]} numberOfLines={1}>
            {turf ? turf.name : "Tag a turf"}
          </Text>
          {turf ? (
            <Pressable onPress={() => setTurf(null)} hitSlop={8} accessibilityLabel="Remove turf tag">
              <MaterialCommunityIcons name="close-circle" size={18} color={colors.textMuted} />
            </Pressable>
          ) : (
            <MaterialCommunityIcons name="chevron-right" size={20} color={colors.textMuted} />
          )}
        </Pressable>
        <Text style={styles.hint}>
          {turf ? "It will also show on this turf's page." : "Not tagged: it shows on your profile and in your followers' feed."}
        </Text>

        {error ? <Text style={styles.error}>{error}</Text> : null}
        <PrimaryButton title="Share post" onPress={share} loading={busy} disabled={!uris.length} />
      </ScrollView>

      <TurfPicker open={picking} onClose={() => setPicking(false)} onPick={(t) => setTurf(t)} />
    </View>
  );
}

// Search active turfs by name.
function TurfPicker({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (t: TurfPick) => void }) {
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<TurfPick[] | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const t = setTimeout(() => {
      let query = supabase.from("turfs").select("id, name, address").eq("status", "active").order("name").limit(12);
      const clean = q.trim().replace(/[%_,()]/g, "");
      if (clean) query = query.ilike("name", `%${clean}%`);
      query.then(({ data }) => {
        if (!cancelled) setRows((data ?? []) as TurfPick[]);
      });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q, open]);

  return (
    <Modal visible={open} transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        {open ? (
          <Animated.View entering={SlideInDown.duration(220)} style={[styles.sheet, { paddingBottom: insets.bottom + spacing.md }]}>
            <Pressable style={styles.sheetGap}>
              <Text style={styles.sheetTitle}>Tag a turf</Text>
              <TextInput
                value={q}
                onChangeText={setQ}
                placeholder="Search turfs"
                placeholderTextColor={colors.textMuted}
                autoFocus
                style={[styles.search, noFocusRing]}
              />
              {!rows ? (
                <ActivityIndicator color={colors.accent} />
              ) : rows.length === 0 ? (
                <Text style={styles.hint}>No turf with that name.</Text>
              ) : (
                <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
                  {rows.map((t) => (
                    <Pressable
                      key={t.id}
                      style={({ pressed }) => [styles.turfRow, pressed && styles.pressed]}
                      onPress={() => {
                        onPick(t);
                        onClose();
                      }}
                    >
                      <MaterialCommunityIcons name="soccer-field" size={20} color={colors.accent} />
                      <View style={styles.flex1}>
                        <Text style={styles.rowText} numberOfLines={1}>
                          {t.name}
                        </Text>
                        {t.address ? (
                          <Text style={styles.hint} numberOfLines={1}>
                            {t.address}
                          </Text>
                        ) : null}
                      </View>
                    </Pressable>
                  ))}
                </ScrollView>
              )}
            </Pressable>
          </Animated.View>
        ) : null}
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  cover: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: radius.md,
    overflow: "hidden",
    backgroundColor: colors.card,
  },
  pickBig: {
    width: "100%",
    aspectRatio: 1.4,
    borderRadius: radius.md,
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  pickText: {
    color: colors.text,
    fontWeight: "800",
  },
  strip: {
    flexDirection: "row",
    gap: spacing.sm,
    flexWrap: "wrap",
  },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: radius.sm,
    overflow: "hidden",
    backgroundColor: colors.card,
  },
  addThumb: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  coverTag: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    textAlign: "center",
    backgroundColor: "rgba(0,0,0,0.6)",
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "800",
  },
  remove: {
    position: "absolute",
    top: 3,
    right: 3,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "rgba(0,0,0,0.7)",
    alignItems: "center",
    justifyContent: "center",
  },
  caption: {
    color: colors.text,
    fontSize: fontSize.md,
    minHeight: 70,
    maxHeight: 160,
    textAlignVertical: "top",
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
  },
  rowText: {
    flex: 1,
    color: colors.text,
    fontWeight: "700",
    fontSize: fontSize.md,
  },
  rowTextOn: {
    color: colors.accent,
  },
  hint: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.sm,
    textAlign: "center",
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
  },
  sheetGap: {
    gap: spacing.sm,
  },
  sheetTitle: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "900",
  },
  search: {
    color: colors.text,
    fontSize: fontSize.md,
    backgroundColor: colors.background,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  list: {
    maxHeight: 320,
  },
  turfRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
  },
  pressed: {
    backgroundColor: colors.border,
  },
  flex1: {
    flex: 1,
  },
});
