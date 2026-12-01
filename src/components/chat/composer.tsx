import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import type { ComponentProps } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, { Easing, FadeIn, SlideInDown } from "react-native-reanimated";

import { DrawingCanvas } from "@/components/chat/drawing";
import { GifPicker } from "@/components/chat/gif-picker";
import { PhotoStickerMaker } from "@/components/chat/photo-sticker";
import { PollMaker } from "@/components/chat/poll";
import { StickerPanel } from "@/components/chat/sticker-panel";
import type { BarTheme } from "@/components/chat/girly-themes";
import { InAppCamera, type Shot } from "@/components/chat/in-app-camera";
import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, noFocusRing, radius, spacing } from "@/constants/theme";
import { CHAT_FILE_TYPES, uploadChatMedia, type ChatMessage, type OutgoingMessage, type SnapStamp } from "@/lib/chat";
import { pitchReportStamp, shrinkPhoto } from "@/lib/chat-media-prep";
import { clearPendingCapture, savePendingCapture, type CaptureKind } from "@/lib/pending-capture";
import { fetchMyGames, groupOf, type MyGame } from "@/lib/games";
import { tapLight } from "@/lib/haptics";
import { formatDay, formatTimeRange } from "@/lib/time";

type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];
type Panel = null | "menu" | "gif" | "sticker" | "booking";

type Props = {
  conversationId: string;
  me: string;
  editing: ChatMessage | null; // a message being edited (its text fills the box)
  onCancelEdit: () => void;
  onSaveEdit: (m: ChatMessage, body: string) => Promise<void>;
  onSend: (m: OutgoingMessage) => Promise<void>; // the chat screen sends (+ shows it straight away)
  bottomSpace: number; // room for the phone's navigation bar
  resume?: CaptureKind; // Android closed the app while the camera was open: finish sending that photo
  replying?: { who: string; text: string } | null; // the message being replied to
  onCancelReply?: () => void;
  look?: BarTheme | null; // the chat theme's colours for this bar (null = the app's normal look)
};

// The bottom of a chat: text box, send, and "+" for everything else.
export function Composer({
  conversationId,
  me,
  editing,
  onCancelEdit,
  onSaveEdit,
  onSend,
  bottomSpace,
  resume,
  replying,
  onCancelReply,
  look,
}: Props) {
  const [text, setText] = useState("");
  const [panel, setPanel] = useState<Panel>(null);
  const [drawing, setDrawing] = useState(false);
  const [camera, setCamera] = useState<null | "photo" | "snap">(null);
  const [makingSticker, setMakingSticker] = useState(false);
  const [makingPoll, setMakingPoll] = useState(false);
  const [stamp, setStamp] = useState<SnapStamp | undefined>(undefined);
  const [uploading, setUploading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Shrink (photos) -> upload to this chat's private folder -> send.
  const handleAsset = useCallback(
    async (kind: CaptureKind, asset: Shot & { mimeType?: string | null }, filter?: string) => {
      setUploading(kind === "video" ? "Uploading video..." : kind === "snap" ? "Sending Pitch Report..." : "Uploading photo...");
      try {
        if (kind === "video") {
          const type = asset.mimeType === "video/quicktime" ? "video/quicktime" : "video/mp4";
          const path = await uploadChatMedia(conversationId, me, asset.uri, type);
          await onSend({ kind: "video", media_path: path, width: asset.width, height: asset.height });
        } else {
          const photo = await shrinkPhoto(asset.uri);
          const path = await uploadChatMedia(conversationId, me, photo.uri, "image/jpeg");
          if (kind === "snap") {
            const { stamp, expiresAt } = await pitchReportStamp();
            await onSend({
              kind: "snap",
              media_path: path,
              width: photo.width,
              height: photo.height,
              stamp: { ...stamp, filter },
              expires_at: expiresAt,
            });
          } else {
            await onSend({ kind: "photo", media_path: path, width: photo.width, height: photo.height });
          }
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Upload failed.");
      } finally {
        setUploading(null);
      }
    },
    [conversationId, me, onSend]
  );

  // Back after Android closed the app during the camera: pick up the photo
  // that was taken (or chosen) and send it as planned.
  const resumed = useRef(false);
  useEffect(() => {
    if (!resume || resumed.current) return;
    resumed.current = true;
    ImagePicker.getPendingResultAsync().then((result) => {
      clearPendingCapture();
      if (result && "assets" in result && !result.canceled && result.assets?.[0]) {
        handleAsset(resume, result.assets[0]);
      }
    });
  }, [resume, handleAsset]);

  // Editing: put the old text in the box.
  useEffect(() => {
    if (editing) setTimeout(() => setText(editing.body ?? ""), 0);
  }, [editing]);

  async function sendText() {
    const body = text.trim();
    if (!body) return;
    tapLight();
    setText("");
    setError(null);
    try {
      if (editing) await onSaveEdit(editing, body);
      else await onSend({ kind: "text", body });
    } catch (e) {
      setText(body);
      setError(e instanceof Error ? e.message : "Couldn't send.");
    }
  }

  // Pick / shoot -> (shrink) -> upload to this chat's private folder -> send.
  // From the gallery: photos and videos.
  async function sendMedia(kind: "photo" | "video") {
    setPanel(null);
    setError(null);
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: kind === "video" ? ["videos"] : ["images"],
      quality: 1,
      videoMaxDuration: 60,
    };
    // Remember where we were, in case Android closes the app meanwhile.
    savePendingCapture(conversationId, kind);
    const result = await ImagePicker.launchImageLibraryAsync(options);
    clearPendingCapture();
    if (result.canceled) return;
    await handleAsset(kind, result.assets[0]);
  }

  // Documents: PDF, Word, Excel, PowerPoint, text. Same private chat folder
  // as photos; the file keeps its real name only inside the message.
  async function sendFile() {
    setPanel(null);
    setError(null);
    const result = await DocumentPicker.getDocumentAsync({ type: DOC_TYPES, copyToCacheDirectory: true, multiple: false });
    if (result.canceled || !result.assets?.[0]) return;
    const file = result.assets[0];
    const type = file.mimeType && CHAT_FILE_TYPES[file.mimeType] ? file.mimeType : typeFromName(file.name);
    if (!type || type.startsWith("image/") || type.startsWith("video/")) {
      setError("Send PDFs, Word, Excel, PowerPoint or text files here (photos and videos have their own buttons).");
      return;
    }
    if (file.size && file.size > 25 * 1024 * 1024) {
      setError("That file is bigger than 25 MB.");
      return;
    }
    setUploading("Uploading file...");
    try {
      const path = await uploadChatMedia(conversationId, me, file.uri, type);
      await onSend({ kind: "file", media_path: path, stamp: { name: file.name.slice(0, 120), size: file.size ?? null, type } });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setUploading(null);
    }
  }

  // The in-app camera (stays inside LFG, so Android never closes the app).
  function openCamera(mode: "photo" | "snap") {
    setPanel(null);
    setError(null);
    setStamp(undefined);
    setCamera(mode);
    if (mode === "snap") {
      pitchReportStamp().then((r) => setStamp(r.stamp));
    }
  }

  async function quick(m: OutgoingMessage) {
    setPanel(null);
    setError(null);
    try {
      await onSend(m);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't send.");
    }
  }

  const ALL_ITEMS: { icon: IconName; label: string; onPress: () => void }[] = [
    { icon: "image-outline", label: "Photo", onPress: () => sendMedia("photo") },
    { icon: "camera-outline", label: "Camera", onPress: () => openCamera("photo") },
    { icon: "video-outline", label: "Video", onPress: () => sendMedia("video") },
    { icon: "file-document-outline", label: "File", onPress: sendFile },
    { icon: "file-gif-box", label: "GIF", onPress: () => setPanel("gif") },
    { icon: "sticker-emoji", label: "Sticker", onPress: () => setPanel("sticker") },
    {
      icon: "draw",
      label: "Draw",
      onPress: () => {
        setPanel(null);
        setDrawing(true);
      },
    },
    { icon: "camera-iris", label: "Pitch Report", onPress: () => openCamera("snap") },
    {
      icon: "poll",
      label: "Poll",
      onPress: () => {
        setPanel(null);
        setMakingPoll(true);
      },
    },
    {
      icon: "account-group",
      label: "Huddle",
      onPress: () => {
        setPanel(null);
        router.push({ pathname: "/huddle/new", params: { conv: conversationId } });
      },
    },
    { icon: "ticket-confirmation-outline", label: "My booking", onPress: () => setPanel("booking") },
  ];
  const MENU = ALL_ITEMS;

  return (
    <View
      style={[styles.bar, { paddingBottom: spacing.sm + bottomSpace }, look && { backgroundColor: look.bg, borderTopColor: look.border }]}
    >
      {editing ? (
        <Animated.View entering={FadeIn.duration(150)} style={styles.editing}>
          <MaterialCommunityIcons name="pencil" size={16} color={colors.accent} />
          <Text style={[styles.editingText, look && { color: look.muted }]}>Editing message</Text>
          <Pressable
            onPress={() => {
              setText("");
              onCancelEdit();
            }}
            hitSlop={10}
          >
            <MaterialCommunityIcons name="close" size={18} color={colors.textMuted} />
          </Pressable>
        </Animated.View>
      ) : null}
      {replying && !editing ? (
        <Animated.View entering={SlideInDown.duration(180)} style={styles.replyBar}>
          <MaterialCommunityIcons name="reply" size={18} color={colors.accent} />
          <View style={styles.flex1}>
            <Text style={styles.replyWho}>Replying to {replying.who}</Text>
            <Text style={[styles.replyText, look && { color: look.muted }]} numberOfLines={1}>
              {replying.text}
            </Text>
          </View>
          <Pressable onPress={onCancelReply} hitSlop={10} accessibilityLabel="Cancel reply">
            <MaterialCommunityIcons name="close" size={18} color={colors.textMuted} />
          </Pressable>
        </Animated.View>
      ) : null}
      {uploading ? (
        <View style={styles.editing}>
          <ActivityIndicator size="small" color={colors.accent} />
          <Text style={styles.editingText}>{uploading}</Text>
        </View>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.row}>
        {!editing ? (
          <PressableScale
            onPress={() => setPanel("menu")}
            style={[styles.plus, look && { borderColor: look.accent, backgroundColor: look.field }]}
            accessibilityLabel="Send something else"
          >
            <MaterialCommunityIcons name="plus" size={24} color={look ? look.accent : colors.accent} />
          </PressableScale>
        ) : null}
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={editing ? "Edit message" : "Message"}
          placeholderTextColor={look ? look.muted : colors.textMuted}
          style={[styles.input, noFocusRing, look && { backgroundColor: look.field, borderColor: look.border, color: look.fg }]}
          multiline
          maxLength={1000}
        />
        <PressableScale
          onPress={sendText}
          disabled={!text.trim()}
          style={[styles.send, look && { backgroundColor: look.accent }, !text.trim() && styles.sendOff]}
          accessibilityLabel="Send"
        >
          <MaterialCommunityIcons name={editing ? "check" : "send"} size={20} color={look ? look.onAccent : colors.onAccent} />
        </PressableScale>
      </View>

      {/* "+" sheet: the menu, or the GIF / sticker / booking pickers */}
      <Modal visible={panel !== null} transparent animationType="none" statusBarTranslucent onRequestClose={() => setPanel(null)}>
        <Pressable style={styles.backdrop} onPress={() => setPanel(null)}>
          <Animated.View
            entering={SlideInDown.duration(240).easing(Easing.out(Easing.cubic))}
            style={[styles.sheet, { paddingBottom: spacing.lg + bottomSpace }]}
          >
            <Pressable>
              {panel === "menu" ? (
                <View style={styles.grid}>
                  {MENU.map((item, i) => (
                    <Animated.View key={item.label} entering={FadeIn.delay(i * 25).duration(180)} style={styles.cell}>
                      <PressableScale onPress={item.onPress} style={styles.cellButton}>
                        <View style={styles.cellIcon}>
                          <MaterialCommunityIcons name={item.icon} size={26} color={colors.accent} />
                        </View>
                        <Text style={styles.cellText}>{item.label}</Text>
                      </PressableScale>
                    </Animated.View>
                  ))}
                </View>
              ) : panel === "gif" ? (
                <GifPicker onPick={(g) => quick({ kind: "gif", gif_url: g.url, width: g.width, height: g.height })} />
              ) : panel === "sticker" ? (
                <StickerPanel
                  onPickLfg={(id) => quick({ kind: "sticker", sticker: id })}
                  onPickGiphy={(g) => quick({ kind: "gif", gif_url: g.url, width: g.width, height: g.height })}
                  onFromPhoto={() => {
                    setPanel(null);
                    setMakingSticker(true);
                  }}
                />
              ) : panel === "booking" ? (
                <BookingPicker onPick={(code) => quick({ kind: "booking", booking_code: code })} />
              ) : null}
            </Pressable>
          </Animated.View>
        </Pressable>
      </Modal>

      <PollMaker open={makingPoll} conversationId={conversationId} onClose={() => setMakingPoll(false)} bottomSpace={bottomSpace} />

      <PhotoStickerMaker
        open={makingSticker}
        onClose={() => setMakingSticker(false)}
        onSend={async (photoUri, look) => {
          setUploading("Sending sticker...");
          setError(null);
          try {
            const path = await uploadChatMedia(conversationId, me, photoUri, "image/jpeg");
            await onSend({ kind: "photo_sticker", media_path: path, stamp: look, width: 600, height: 600 });
          } catch (e) {
            setError(e instanceof Error ? e.message : "Couldn't send the sticker.");
          } finally {
            setUploading(null);
          }
        }}
      />

      <InAppCamera
        open={camera !== null}
        mode={camera ?? "photo"}
        stamp={stamp}
        onClose={() => setCamera(null)}
        onUse={(shot, filter) => {
          const kind = camera === "snap" ? "snap" : "photo";
          setCamera(null);
          handleAsset(kind, shot, kind === "snap" ? filter : undefined);
        }}
      />

      <DrawingCanvas
        open={drawing}
        onClose={() => setDrawing(false)}
        onSend={(strokes) => {
          setDrawing(false);
          quick({ kind: "drawing", drawing: { strokes } });
        }}
      />
    </View>
  );
}

// Documents the File button offers (the bucket allows exactly these too).
const DOC_TYPES = Object.keys(CHAT_FILE_TYPES).filter((t) => !t.startsWith("image/") && !t.startsWith("video/"));

// Some phones don't say what type a file is: go by its ending instead.
function typeFromName(name: string): string | null {
  const ext = name.split(".").pop()?.toLowerCase();
  const hit = Object.entries(CHAT_FILE_TYPES).find(([, e]) => e === ext);
  return hit ? hit[0] : null;
}

// Your upcoming bookings, to share one into this chat.
function BookingPicker({ onPick }: { onPick: (code: string) => void }) {
  const [games, setGames] = useState<MyGame[] | null>(null);
  useEffect(() => {
    fetchMyGames()
      .then((rows) => setGames(rows.filter((g) => g.slot && groupOf(g) === "upcoming")))
      .catch(() => setGames([]));
  }, []);
  if (!games) return <ActivityIndicator color={colors.accent} style={styles.spinner} />;
  return (
    <FlatList
      style={styles.stickerScroll}
      data={games}
      keyExtractor={(g) => g.id}
      ListEmptyComponent={<Text style={styles.empty}>No upcoming bookings to share.</Text>}
      renderItem={({ item }) => (
        <PressableScale style={styles.bookingRow} onPress={() => onPick(item.code)}>
          <MaterialCommunityIcons name="ticket-confirmation" size={22} color={colors.accent} />
          <View style={styles.flex1}>
            <Text style={styles.bookingTitle} numberOfLines={1}>
              {item.slot!.turf.name}
            </Text>
            <Text style={styles.bookingSub}>
              {formatDay(item.slot!.starts_at)} · {formatTimeRange(item.slot!.starts_at, item.slot!.ends_at)} · {item.code}
            </Text>
          </View>
          <MaterialCommunityIcons name="send" size={18} color={colors.textMuted} />
        </PressableScale>
      )}
    />
  );
}

const styles = StyleSheet.create({
  bar: {
    borderTopColor: colors.border,
    borderTopWidth: 1,
    backgroundColor: colors.background,
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.sm,
    gap: spacing.xs,
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: spacing.sm,
  },
  plus: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderColor: colors.accent,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  input: {
    flex: 1,
    maxHeight: 120,
    color: colors.text,
    fontSize: fontSize.md,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  send: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  sendOff: {
    opacity: 0.4,
  },
  editing: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
  },
  editingText: {
    flex: 1,
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
  replyBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: 6,
    paddingHorizontal: spacing.sm,
    borderLeftColor: colors.accent,
    borderLeftWidth: 3,
    backgroundColor: colors.card,
    borderRadius: radius.sm,
  },
  replyWho: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: "900",
  },
  replyText: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.sm,
    paddingHorizontal: spacing.sm,
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderColor: colors.border,
    borderWidth: 1,
    padding: spacing.lg,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    rowGap: spacing.md,
  },
  cell: {
    width: "33.3%",
  },
  cellButton: {
    alignItems: "center",
    gap: 6,
  },
  cellIcon: {
    width: 56,
    height: 56,
    borderRadius: radius.lg,
    backgroundColor: colors.accentSurface,
    alignItems: "center",
    justifyContent: "center",
  },
  cellText: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
  stickerScroll: {
    maxHeight: 360,
  },
  spinner: {
    margin: spacing.xl,
  },
  empty: {
    color: colors.textMuted,
    textAlign: "center",
    padding: spacing.lg,
  },
  bookingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
  },
  flex1: {
    flex: 1,
  },
  bookingTitle: {
    color: colors.text,
    fontWeight: "800",
    fontSize: fontSize.md,
  },
  bookingSub: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
});
