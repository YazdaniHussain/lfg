import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { router, Stack, useFocusEffect } from "expo-router";
import type { ComponentProps } from "react";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, { FadeIn, FadeInDown, SlideInDown, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { InAppCamera } from "@/components/chat/in-app-camera";
import { BackgroundSheet, DrawLayer, StyleSheetPicker, TextEditor } from "@/components/stories/editor-tools";
import { StoryCanvas } from "@/components/stories/story-canvas";
import { colors, fontSize, noFocusRing, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { takeSticker } from "@/lib/story-handoff";
import { buzzSuccess } from "@/lib/haptics";
import { photoColors } from "@/lib/photo-colors";
import { timeAgo } from "@/lib/notification-types";
import {
  CANVAS_RATIO,
  emptyLayout,
  fitMedia,
  newId,
  toggleFill,
  type Item,
  type Layout,
  type MediaItem,
  type StickerItem,
  type TextItem,
} from "@/lib/story-layout";
import {
  AUDIENCE_LABEL,
  STORY_HOURS,
  deleteDraft,
  fetchDrafts,
  fetchMyStoryLists,
  postLayoutStory,
  saveDraft,
  useStoryUrl,
  type Audience,
  type Draft,
  type StoryList,
} from "@/lib/stories";
import { StickerMaker } from "@/components/stories/sticker-maker";
import { TONE_ORDER } from "@/components/stories/story-stickers";
import { MusicPicker } from "@/components/stories/music-picker";
import { MusicTimeContext, useStoryMusic } from "@/components/stories/story-music";

type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];

// Add a story: start from the gallery, the camera, "Create" (words on a
// background) or a blank page, or open a draft. Then place everything on
// the 9:16 canvas: drag, pinch to zoom, twist to turn; add text, drawings,
// more photos and a background; save as a draft (7 days) or share.
export default function NewStoryScreen() {
  const { session } = useAuth();
  const me = session?.user.id ?? "";
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();
  const [handoff] = useState(() => takeSticker());
  // Full-story sticker: it IS the page. Overlay: waits for the photo / video it goes on.
  const [layout, setLayout] = useState<Layout | null>(() =>
    handoff?.mode === "story"
      ? {
          ...emptyLayout(),
          items: [
            toggleFill({
              id: newId(),
              type: "media",
              kind: "photo",
              png: true,
              aspect: handoff.aspect,
              uri: handoff.uri,
              ...fitMedia(handoff.aspect),
            }),
          ],
        }
      : null
  );
  const [overlay, setOverlay] = useState(handoff?.mode === "overlay" ? handoff : null);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [tool, setTool] = useState<null | "text" | "draw" | "bg" | "style" | "share" | "sticker">(null);
  const [editingText, setEditingText] = useState<TextItem | null>(null);
  const [editingSticker, setEditingSticker] = useState<StickerItem | null>(null); // a placed sticker being changed
  const [musicOpen, setMusicOpen] = useState(false);
  const [camera, setCamera] = useState(false);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      fetchDrafts()
        .then(setDrafts)
        .catch(() => setDrafts([]));
    }, [])
  );

  // The canvas as big as fits between the top tools and the bottom bar.
  const canvasW = Math.min(winW, (winH - insets.top - insets.bottom - 130) / CANVAS_RATIO);

  const update = (fn: (l: Layout) => Layout) => setLayout((l) => (l ? fn(l) : l));

  // Start a story; an overlay sticker waiting to be shared goes on top.
  function begin(l: Layout) {
    if (overlay) {
      l = {
        ...l,
        items: [
          ...l.items,
          {
            id: newId(),
            type: "media",
            kind: "photo",
            png: true,
            aspect: overlay.aspect,
            uri: overlay.uri,
            x: 0.5,
            y: 0.42,
            scale: 0.72,
            rot: 0,
          },
        ],
      };
      setOverlay(null);
    }
    setLayout(l);
  }
  const putItem = (item: Item) =>
    update((l) => ({
      ...l,
      items: l.items.some((i) => i.id === item.id) ? l.items.map((i) => (i.id === item.id ? item : i)) : [...l.items, item],
    }));

  // ---------- starting points ----------
  async function pickMedia(start: boolean) {
    setError(null);
    const r = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images", "videos"],
      quality: 1,
      videoMaxDuration: 60,
      allowsMultipleSelection: true,
      selectionLimit: 5,
    });
    if (r.canceled) return;
    const items: MediaItem[] = r.assets.map((a, i) => {
      const aspect = a.width && a.height ? a.width / a.height : 1;
      const fit = fitMedia(aspect);
      // several photos: a slight fan so they don't hide each other
      return {
        id: newId(),
        type: "media",
        kind: a.type === "video" ? "video" : "photo",
        aspect,
        uri: a.uri,
        mimeType: a.mimeType,
        durationMs: a.duration ?? null,
        ...fit,
        scale: r.assets.length > 1 ? fit.scale * 0.6 : fit.scale,
        x: r.assets.length > 1 ? 0.3 + (0.4 * i) / Math.max(1, r.assets.length - 1) : 0.5,
        y: r.assets.length > 1 ? 0.35 + 0.12 * i : 0.5,
        rot: r.assets.length > 1 ? (i % 2 ? 6 : -6) : 0,
      };
    });
    if (start) {
      begin({ ...emptyLayout(), items });
      const photo = items.find((i) => i.kind === "photo");
      if (photo?.uri) matchBackground(photo.uri);
    } else update((l) => ({ ...l, items: [...l.items, ...items] }));
  }

  function startCreate() {
    begin(emptyLayout({ kind: "gradient", colors: ["#FF4FD8", "#7A5CFF"] }));
    addText();
  }

  function addText() {
    setEditingText({
      id: newId(),
      type: "text",
      text: "",
      font: "classic",
      color: "#FFFFFF",
      bg: "none",
      align: "center",
      x: 0.5,
      y: 0.45,
      scale: 1,
      rot: 0,
    });
  }

  function openDraft(d: Draft) {
    setDraftId(d.id);
    setLayout(d.layout);
  }

  async function keepDraft() {
    if (!layout) return;
    setBusy("draft");
    setError(null);
    try {
      const saved = await saveDraft(me, draftId, layout);
      setDraftId(saved.id);
      setLayout(saved.layout);
      buzzSuccess();
      setNote("Saved to drafts for 7 days");
      setTimeout(() => setNote(null), 1800);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save the draft.");
    } finally {
      setBusy(null);
    }
  }

  const selectedItem = layout?.items.find((i) => i.id === selected) ?? null;
  const songTime = useStoryMusic(layout?.music, !musicOpen && tool === null);

  // A photo of the story, for the "From your photo" colours.
  const firstPhoto = layout?.items.find((i): i is MediaItem => i.type === "media" && i.kind === "photo") ?? null;
  const firstPhotoUrl = useStoryUrl(firstPhoto && !firstPhoto.uri ? (firstPhoto.path ?? null) : null);
  const photoSource = firstPhoto?.uri ?? firstPhotoUrl ?? null;

  // Like Instagram: the background starts as a gradient of the photo's own colours.
  function matchBackground(uri: string) {
    photoColors(uri)
      .then((c) => update((l) => ({ ...l, bg: { kind: "gradient", colors: [c.top, c.bottom] } })))
      .catch(() => undefined);
  }

  async function pickBackgroundPhoto() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1 });
    if (r.canceled) return;
    update((l) => ({ ...l, bg: { kind: "photo", uri: r.assets[0].uri, blur: false } }));
  }

  // ---------- start screen ----------
  if (!layout) {
    const OPTIONS: { icon: IconName; label: string; hint: string; onPress: () => void }[] = [
      { icon: "image-multiple-outline", label: "Gallery", hint: "Photos or videos (up to 5)", onPress: () => pickMedia(true) },
      { icon: "camera-outline", label: "Camera", hint: "Take a photo now", onPress: () => setCamera(true) },
      { icon: "format-text", label: "Create", hint: "Words on a background", onPress: startCreate },
      {
        icon: "card-outline",
        label: "Blank",
        hint: "An empty page to fill",
        onPress: () => begin(emptyLayout({ kind: "color", color: "#0B0B0B" })),
      },
    ];
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <Stack.Screen options={{ headerShown: true }} />
        {overlay ? (
          <Animated.View entering={FadeInDown.duration(250)} style={styles.banner}>
            <MaterialCommunityIcons name="sticker-emoji" size={22} color={colors.onAccent} />
            <Text style={styles.bannerText}>Pick the photo or video your sticker goes on. You can move both after.</Text>
          </Animated.View>
        ) : null}
        <View style={styles.grid}>
          {OPTIONS.map((o, i) => (
            <Animated.View key={o.label} entering={FadeInDown.delay(i * 60).duration(250)} style={styles.cell}>
              <Pressable style={styles.option} onPress={o.onPress}>
                <MaterialCommunityIcons name={o.icon} size={34} color={colors.accent} />
                <Text style={styles.optionTitle}>{o.label}</Text>
                <Text style={styles.hint}>{o.hint}</Text>
              </Pressable>
            </Animated.View>
          ))}
        </View>

        <Text style={styles.section}>Drafts {drafts.length ? `(${drafts.length})` : ""}</Text>
        {drafts.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.drafts}>
            {drafts.map((d) => (
              <Animated.View key={d.id} entering={ZoomIn.duration(200)} style={styles.draft}>
                <Pressable onPress={() => openDraft(d)}>
                  <View style={styles.draftThumb} pointerEvents="none">
                    <StoryCanvas layout={d.layout} width={96} paused />
                  </View>
                </Pressable>
                <Text style={styles.draftTime}>{timeAgo(d.updated_at)}</Text>
                <Pressable onPress={() => deleteDraft(d.id).then(() => setDrafts((l) => l.filter((x) => x.id !== d.id)))} hitSlop={6}>
                  <Text style={styles.draftDelete}>Delete</Text>
                </Pressable>
              </Animated.View>
            ))}
          </ScrollView>
        ) : (
          <Text style={styles.hint}>Save a story you&apos;re making as a draft; it stays here for 7 days.</Text>
        )}

        <Pressable style={styles.archiveLink} onPress={() => router.push("/story-archive")}>
          <MaterialCommunityIcons name="archive-clock-outline" size={22} color={colors.accent} />
          <Text style={styles.optionTitle}>My story archive</Text>
          <MaterialCommunityIcons name="chevron-right" size={22} color={colors.textMuted} />
        </Pressable>

        <InAppCamera
          open={camera}
          mode="photo"
          onClose={() => setCamera(false)}
          onUse={(shot) => {
            setCamera(false);
            const aspect = shot.width / shot.height;
            begin({
              ...emptyLayout(),
              items: [{ id: newId(), type: "media", kind: "photo", aspect, uri: shot.uri, ...fitMedia(aspect) }],
            });
            matchBackground(shot.uri);
          }}
        />
      </ScrollView>
    );
  }

  // ---------- editor ----------
  return (
    <View style={[styles.editor, { paddingTop: insets.top + spacing.sm }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.toolbar}>
        <Pressable
          onPress={() => {
            setLayout(null);
            setDraftId(null);
            setSelected(null);
          }}
          hitSlop={10}
          accessibilityLabel="Back"
        >
          <MaterialCommunityIcons name="close" size={28} color="#FFFFFF" />
        </Pressable>
        <View style={styles.tools}>
          <Tool icon="format-text" label="Text" onPress={addText} />
          <Tool
            icon="sticker-emoji"
            label="Stickers"
            onPress={() => {
              setSelected(null);
              setTool("sticker");
            }}
          />
          <Tool
            icon="draw"
            label="Draw"
            onPress={() => {
              setSelected(null);
              setTool("draw");
            }}
          />
          <Tool icon="image-plus" label="Photo" onPress={() => pickMedia(false)} />
          <Tool icon="palette-outline" label="Background" onPress={() => setTool("bg")} />
          <Tool icon="auto-fix" label="Style" onPress={() => setTool("style")} />
          <Tool icon={busy === "draft" ? "timer-sand" : "content-save-outline"} label="Draft" onPress={keepDraft} />
        </View>
      </View>

      <View style={styles.stage}>
        <View style={{ width: canvasW, height: canvasW * CANVAS_RATIO }}>
          <MusicTimeContext.Provider value={songTime}>
            <StoryCanvas
              layout={layout}
              width={canvasW}
              editable={tool !== "draw"}
              selectedId={selected}
              onSelect={setSelected}
              onChange={putItem}
              onEditText={(t) => setEditingText(t)}
              onEditSticker={(st) => (st.kind === "music" ? setMusicOpen(true) : setEditingSticker(st))}
            />
          </MusicTimeContext.Provider>
          {tool === "draw" ? (
            <DrawLayer
              width={canvasW}
              strokes={layout.drawing}
              onDone={(drawing) => {
                update((l) => ({ ...l, drawing }));
                setTool(null);
              }}
            />
          ) : null}
        </View>
      </View>

      {note ? <Text style={styles.note}>{note}</Text> : null}
      {error ? <Text style={styles.errorDark}>{error}</Text> : null}

      <View style={[styles.bottom, { paddingBottom: insets.bottom + spacing.md }]}>
        {selectedItem ? (
          <Animated.View entering={FadeIn.duration(150)} style={styles.selectedBar}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.selectedRow}>
              {selectedItem.type === "text" ? (
                <Pressable style={styles.smallBtn} onPress={() => setEditingText(selectedItem)}>
                  <MaterialCommunityIcons name="pencil" size={18} color="#FFFFFF" />
                  <Text style={styles.smallText}>Edit</Text>
                </Pressable>
              ) : selectedItem.type === "sticker" ? (
                <>
                  <Pressable style={styles.smallBtn} onPress={() => setEditingSticker(selectedItem)}>
                    <MaterialCommunityIcons name="pencil" size={18} color="#FFFFFF" />
                    <Text style={styles.smallText}>Edit</Text>
                  </Pressable>
                  {/* go round the colour looks: white, dark, lime, pink */}
                  <Pressable
                    style={styles.smallBtn}
                    onPress={() =>
                      putItem({ ...selectedItem, tone: TONE_ORDER[(TONE_ORDER.indexOf(selectedItem.tone) + 1) % TONE_ORDER.length] })
                    }
                  >
                    <MaterialCommunityIcons name="palette-outline" size={18} color="#FFFFFF" />
                    <Text style={styles.smallText}>Colour</Text>
                  </Pressable>
                </>
              ) : (
                <Pressable
                  style={[styles.smallBtn, selectedItem.beforeFill && styles.smallOn]}
                  onPress={() => putItem(toggleFill(selectedItem))}
                >
                  <MaterialCommunityIcons name={selectedItem.beforeFill ? "fullscreen-exit" : "fullscreen"} size={18} color="#FFFFFF" />
                  <Text style={styles.smallText}>{selectedItem.beforeFill ? "Restore" : "Fill"}</Text>
                </Pressable>
              )}
              <Pressable style={styles.smallBtn} onPress={() => putItem({ ...selectedItem, x: 0.5, y: 0.5, rot: 0 })}>
                <MaterialCommunityIcons name="format-align-middle" size={18} color="#FFFFFF" />
                <Text style={styles.smallText}>Center</Text>
              </Pressable>
              <Pressable
                style={styles.smallBtn}
                onPress={() => update((l) => ({ ...l, items: [...l.items.filter((i) => i.id !== selectedItem.id), selectedItem] }))}
              >
                <MaterialCommunityIcons name="arrange-bring-to-front" size={18} color="#FFFFFF" />
                <Text style={styles.smallText}>Front</Text>
              </Pressable>
              <Pressable
                style={styles.smallBtn}
                onPress={() => {
                  update((l) => ({ ...l, items: l.items.filter((i) => i.id !== selectedItem.id) }));
                  setSelected(null);
                }}
              >
                <MaterialCommunityIcons name="delete-outline" size={18} color="#FF6B6B" />
                <Text style={[styles.smallText, styles.red]}>Delete</Text>
              </Pressable>
            </ScrollView>
          </Animated.View>
        ) : (
          <Text style={styles.tip}>Drag to move · pinch and twist to zoom and turn</Text>
        )}
        <Pressable style={styles.next} onPress={() => setTool("share")} disabled={!layout.items.length && !layout.drawing.length}>
          <Text style={styles.nextText}>Next</Text>
          <MaterialCommunityIcons name="arrow-right" size={18} color="#0B0B0B" />
        </Pressable>
      </View>

      {musicOpen && layout ? (
        <MusicPicker
          current={layout.music ?? null}
          currentLook={layout.items.find((i): i is StickerItem => i.type === "sticker" && i.kind === "music")?.look ?? null}
          onClose={() => setMusicOpen(false)}
          onDone={(music, look) => {
            setMusicOpen(false);
            setTool(null);
            const old = layout.items.find((i): i is StickerItem => i.type === "sticker" && i.kind === "music");
            const sticker: StickerItem | null =
              music && look
                ? {
                    ...(old ?? { id: newId(), x: 0.5, y: 0.3, scale: 1, rot: 0, tone: "dark" as const }),
                    type: "sticker",
                    kind: "music",
                    text: music.title,
                    look,
                  }
                : null;
            // one song per story; its sticker is optional
            update((l) => ({
              ...l,
              music,
              items: [...l.items.filter((i) => !(i.type === "sticker" && i.kind === "music")), ...(sticker ? [sticker] : [])],
            }));
            if (sticker) setSelected(sticker.id);
          }}
        />
      ) : null}
      {tool === "sticker" || editingSticker ? (
        <StickerMaker
          onMusic={() => {
            setTool(null);
            setMusicOpen(true);
          }}
          editing={editingSticker}
          onClose={() => {
            setTool(null);
            setEditingSticker(null);
          }}
          onDone={(st) => {
            putItem(st);
            setSelected(st.id);
            setTool(null);
            setEditingSticker(null);
          }}
        />
      ) : null}
      <TextEditor
        item={editingText}
        onCancel={() => setEditingText(null)}
        onDone={(t) => {
          putItem(t);
          setSelected(t.id);
          setEditingText(null);
        }}
      />
      <BackgroundSheet
        open={tool === "bg"}
        current={layout.bg}
        photoSource={photoSource}
        onPick={(bg) => update((l) => ({ ...l, bg }))}
        onPickPhoto={pickBackgroundPhoto}
        onClose={() => setTool(null)}
      />
      <StyleSheetPicker
        open={tool === "style"}
        current={layout.style ?? null}
        onPick={(style) => update((l) => ({ ...l, style, seed: l.seed ?? newId() }))}
        onRemix={() => update((l) => ({ ...l, seed: newId() }))}
        onClose={() => setTool(null)}
      />
      {tool === "share" ? (
        <ShareSheet
          onClose={() => setTool(null)}
          onShare={async ({ caption, audience, listId, hours, liveComments }) => {
            await postLayoutStory({ me, layout, caption, audience, listId, draftId, hours, liveComments });
            buzzSuccess();
            router.back();
          }}
        />
      ) : null}
    </View>
  );
}

function Tool({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.tool} accessibilityLabel={label} hitSlop={6}>
      <MaterialCommunityIcons name={icon} size={26} color="#FFFFFF" />
    </Pressable>
  );
}

type ShareChoice = { caption: string; audience: Audience; listId: string | null; hours: number; liveComments: boolean };

// Caption, who can see it, how long it stays up, live comments, then Share.
function ShareSheet({ onClose, onShare }: { onClose: () => void; onShare: (choice: ShareChoice) => Promise<void> }) {
  const insets = useSafeAreaInsets();
  const [caption, setCaption] = useState("");
  const [audience, setAudience] = useState<Audience>("followers");
  const [lists, setLists] = useState<StoryList[]>([]);
  const [listId, setListId] = useState<string | null>(null);
  const [hours, setHours] = useState(24);
  const [liveComments, setLiveComments] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      fetchMyStoryLists()
        .then(setLists)
        .catch(() => setLists([]));
    }, [])
  );

  async function share() {
    if (audience === "list" && !listId) {
      setError("Pick a list, or make one.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onShare({ caption, audience, listId, hours, liveComments });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't share your story.");
      setBusy(false);
    }
  }

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.flex1} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <Pressable style={styles.backdrop} onPress={onClose}>
          <Animated.View entering={SlideInDown.duration(220)} style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
            <Pressable style={styles.sheetGap}>
              <Text style={styles.sheetTitle}>Share your story</Text>
              <TextInput
                value={caption}
                onChangeText={setCaption}
                placeholder="Caption (optional)"
                placeholderTextColor={colors.textMuted}
                maxLength={200}
                style={[styles.input, noFocusRing]}
              />
              <Text style={styles.label}>Who can see it</Text>
              <View style={styles.segments}>
                {(["followers", "following", "list"] as Audience[]).map((a) => (
                  <Pressable key={a} onPress={() => setAudience(a)} style={[styles.segment, audience === a && styles.segmentOn]}>
                    <Text style={[styles.segmentText, audience === a && styles.segmentTextOn]}>{AUDIENCE_LABEL[a]}</Text>
                  </Pressable>
                ))}
              </View>
              {audience === "list" ? (
                <View style={styles.lists}>
                  {lists.map((l) => (
                    <Pressable key={l.id} onPress={() => setListId(l.id)} style={[styles.chip, listId === l.id && styles.chipOn]}>
                      <Text style={[styles.chipText, listId === l.id && styles.chipTextOn]}>
                        {l.name} · {l.members}
                      </Text>
                    </Pressable>
                  ))}
                  <Pressable onPress={() => router.push("/story-lists")} style={styles.chip}>
                    <Text style={styles.chipText}>{lists.length ? "Edit lists" : "+ Make a list"}</Text>
                  </Pressable>
                </View>
              ) : (
                <Text style={styles.hint}>{audience === "followers" ? "Everyone who follows you." : "Only people you follow."}</Text>
              )}
              {/* how long it stays up + live comments, in one small row each */}
              <View style={styles.smallRow}>
                <MaterialCommunityIcons name="timer-outline" size={16} color={colors.textMuted} />
                {STORY_HOURS.map((h) => (
                  <Pressable key={h} onPress={() => setHours(h)} style={[styles.mini, hours === h && styles.miniOn]} hitSlop={4}>
                    <Text style={[styles.miniText, hours === h && styles.miniTextOn]}>{h}h</Text>
                  </Pressable>
                ))}
              </View>
              <Pressable onPress={() => setLiveComments((v) => !v)} style={styles.smallRow} accessibilityRole="switch">
                <MaterialCommunityIcons
                  name={liveComments ? "checkbox-marked-circle" : "checkbox-blank-circle-outline"}
                  size={18}
                  color={liveComments ? colors.accent : colors.textMuted}
                />
                <Text style={styles.miniLabel}>Live comments</Text>
                <Text style={styles.hint}>· comments float over your story</Text>
              </Pressable>
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <Pressable style={styles.post} onPress={share} disabled={busy}>
                {busy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={styles.postText}>Share story</Text>}
              </Pressable>
            </Pressable>
          </Animated.View>
        </Pressable>
      </KeyboardAvoidingView>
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
  flex1: {
    flex: 1,
  },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.accent,
  },
  bannerText: {
    flex: 1,
    color: colors.onAccent,
    fontWeight: "800",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.md,
  },
  cell: {
    width: "47.5%",
  },
  option: {
    alignItems: "center",
    gap: 6,
    paddingVertical: spacing.xl,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
  },
  optionTitle: {
    color: colors.text,
    fontWeight: "900",
    fontSize: fontSize.md,
  },
  hint: {
    color: colors.textMuted,
    fontSize: 12,
    textAlign: "center",
  },
  section: {
    color: colors.text,
    fontWeight: "900",
    fontSize: fontSize.md,
    marginTop: spacing.sm,
  },
  drafts: {
    gap: spacing.md,
  },
  draft: {
    alignItems: "center",
    gap: 2,
  },
  draftThumb: {
    width: 96,
    height: 96 * CANVAS_RATIO,
    borderRadius: radius.md,
    overflow: "hidden",
  },
  draftTime: {
    color: colors.textMuted,
    fontSize: 11,
  },
  draftDelete: {
    color: colors.danger,
    fontSize: 11,
    fontWeight: "800",
  },
  archiveLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    marginTop: spacing.sm,
  },
  editor: {
    flex: 1,
    backgroundColor: "#000000",
  },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    height: 48,
  },
  tools: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  tool: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  stage: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  note: {
    color: "#C6FF00",
    textAlign: "center",
    fontWeight: "800",
  },
  errorDark: {
    color: "#FF6B6B",
    textAlign: "center",
  },
  bottom: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    gap: spacing.sm,
  },
  tip: {
    color: "rgba(255,255,255,0.6)",
    fontSize: 12,
    flex: 1,
  },
  selectedBar: {
    flex: 1,
  },
  selectedRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  smallBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  smallOn: {
    backgroundColor: "rgba(198,255,0,0.3)",
  },
  smallText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 12,
  },
  red: {
    color: "#FF6B6B",
  },
  next: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#C6FF00",
    borderRadius: radius.pill,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  nextText: {
    color: "#0B0B0B",
    fontWeight: "900",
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
  input: {
    color: colors.text,
    fontSize: fontSize.md,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  label: {
    color: colors.text,
    fontWeight: "900",
  },
  segments: {
    flexDirection: "row",
    backgroundColor: colors.background,
    borderRadius: radius.pill,
    padding: 3,
  },
  segment: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 8,
    borderRadius: radius.pill,
  },
  segmentOn: {
    backgroundColor: colors.accent,
  },
  segmentText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "800",
  },
  segmentTextOn: {
    color: colors.onAccent,
  },
  smallRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
  },
  mini: {
    paddingVertical: 3,
    paddingHorizontal: 9,
    borderRadius: radius.pill,
    borderColor: colors.border,
    borderWidth: 1,
  },
  miniOn: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  miniText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: "700",
  },
  miniTextOn: {
    color: colors.onAccent,
    fontWeight: "900",
  },
  miniLabel: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
  lists: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
  },
  chip: {
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderColor: colors.border,
    borderWidth: 1.5,
  },
  chipOn: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  chipText: {
    color: colors.text,
    fontWeight: "800",
    fontSize: 12,
  },
  chipTextOn: {
    color: colors.onAccent,
  },
  error: {
    color: colors.danger,
    textAlign: "center",
  },
  post: {
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: spacing.md,
    alignItems: "center",
    marginTop: spacing.sm,
  },
  postText: {
    color: colors.onAccent,
    fontWeight: "900",
    fontSize: fontSize.md,
  },
});
