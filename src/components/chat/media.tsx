import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useVideoPlayer, VideoView } from "expo-video";
import type { ComponentProps } from "react";
import { useEffect, useState } from "react";
import { ActivityIndicator, Linking, Modal, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";

import { SnapOverlay, toFilter } from "@/components/chat/snap-filters";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { chatFileLink, chatMediaUrl, saveSnap, type ChatMessage, type FileInfo, type SnapStamp } from "@/lib/chat";
import { buzzSuccess } from "@/lib/haptics";

type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];

// A private chat photo/video link (signed, short-lived). null = can't open
// (e.g. an expired Pitch Report: storage refuses it).
export function useMediaUrl(path: string | null) {
  const [url, setUrl] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    chatMediaUrl(path).then((u) => {
      if (!cancelled) setUrl(u);
    });
    return () => {
      cancelled = true;
    };
  }, [path]);
  return path ? url : null;
}

// Width x height that fits a bubble, keeping the picture's shape.
function fit(m: ChatMessage, max = 230) {
  const w = m.width ?? 3;
  const h = m.height ?? 4;
  const k = Math.min(max / w, max / h);
  return { width: Math.round(w * k), height: Math.round(h * k) };
}

export function PhotoMessage({ m }: { m: ChatMessage }) {
  const url = useMediaUrl(m.media_path);
  const [open, setOpen] = useState(false);
  const size = fit(m);
  return (
    <>
      <Pressable onPress={() => url && setOpen(true)} style={[styles.media, size]}>
        {url ? (
          <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
        ) : (
          <ActivityIndicator color={colors.accent} />
        )}
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.viewer} onPress={() => setOpen(false)}>
          {url ? <Image source={{ uri: url }} style={styles.full} contentFit="contain" /> : null}
        </Pressable>
      </Modal>
    </>
  );
}

export function VideoMessage({ m }: { m: ChatMessage }) {
  const url = useMediaUrl(m.media_path);
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable onPress={() => url && setOpen(true)} style={[styles.media, styles.video, fit(m, 220)]}>
        {url === undefined ? (
          <ActivityIndicator color={colors.accent} />
        ) : (
          <View style={styles.play}>
            <MaterialCommunityIcons name="play" size={34} color="#0B0B0B" />
          </View>
        )}
        <Text style={styles.videoLabel}>Video</Text>
      </Pressable>
      {open && url ? <VideoPlayerModal url={url} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

export function VideoPlayerModal({ url, onClose }: { url: string; onClose: () => void }) {
  const player = useVideoPlayer(url, (p) => {
    p.play();
  });
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.viewer}>
        <VideoView player={player} style={styles.full} nativeControls contentFit="contain" />
        <Pressable onPress={onClose} style={styles.close} hitSlop={10}>
          <MaterialCommunityIcons name="close" size={28} color="#FFFFFF" />
        </Pressable>
      </View>
    </Modal>
  );
}

// Pitch Report: a photo stamped with turf + time + sky, drawn in the filter
// it was taken with. It disappears, unless someone saves it in the chat.
export function SnapMessage({ m, now, me, otherName }: { m: ChatMessage; now: number; me: string; otherName: string }) {
  const [savedNow, setSavedNow] = useState(false); // saved here, before the live update arrives
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const saved = !!m.saved_at || savedNow;
  const expired = !saved && (!m.expires_at || new Date(m.expires_at).getTime() <= now);
  const url = useMediaUrl(expired ? null : m.media_path);
  const [open, setOpen] = useState(false);
  const { width: winW, height: winH } = useWindowDimensions();
  const stamp = m.stamp as SnapStamp | null;

  if (expired) {
    return (
      <View style={[styles.media, styles.expired]}>
        <MaterialCommunityIcons name="camera-off-outline" size={26} color={colors.textMuted} />
        <Text style={styles.expiredText}>Pitch Report expired</Text>
        {stamp?.turf ? <Text style={styles.expiredSub}>{stamp.turf}</Text> : null}
      </View>
    );
  }

  const left = m.expires_at ? Math.max(0, new Date(m.expires_at).getTime() - now) : 0;
  const leftText = left > 3600000 ? `${Math.round(left / 3600000)}h` : `${Math.max(1, Math.round(left / 60000))}m`;
  const savedBy = m.saved_by ?? (savedNow ? me : null);
  const text = {
    turf: stamp?.turf ?? null,
    line: `${stamp?.time ?? ""} · ${stamp?.sky ?? ""}`,
    timer: saved ? `📌 Saved by ${savedBy === me ? "you" : otherName}` : `⏳ disappears in ${leftText}`,
  };
  const filter = toFilter(stamp?.filter);

  // Full screen: the photo's own shape, as big as fits.
  const ratio = (m.width ?? 3) / (m.height ?? 4);
  const fullW = Math.min(winW, winH * 0.82 * ratio);

  async function save() {
    setSaving(true);
    setSaveError(null);
    try {
      await saveSnap(m.id);
      setSavedNow(true);
      buzzSuccess();
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Couldn't save it.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Pressable onPress={() => url && setOpen(true)} style={[styles.media, { width: 230, height: 300 }]}>
        {url ? (
          <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="cover" />
        ) : (
          <ActivityIndicator color={colors.accent} />
        )}
        <SnapOverlay filter={filter} text={text} />
      </Pressable>
      {!saved && !m.pending ? (
        <Pressable onPress={save} disabled={saving} style={styles.saveButton} accessibilityLabel="Save in chat">
          {saving ? (
            <ActivityIndicator size="small" color={colors.accent} />
          ) : (
            <MaterialCommunityIcons name="pin-outline" size={14} color={colors.accent} />
          )}
          <Text style={styles.saveText}>Save in chat</Text>
        </Pressable>
      ) : null}
      {saveError ? <Text style={styles.saveError}>{saveError}</Text> : null}
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.viewer} onPress={() => setOpen(false)}>
          <View style={{ width: fullW, height: fullW / ratio }}>
            {url ? <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
            <SnapOverlay filter={filter} text={text} big />
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

// A shared document: icon, name, size. Tap = open it (a 60-second private link).
export const FILE_ICONS: Record<string, IconName> = {
  pdf: "file-pdf-box",
  doc: "file-word-box",
  docx: "file-word-box",
  xls: "file-excel-box",
  xlsx: "file-excel-box",
  csv: "file-delimited-outline",
  ppt: "file-powerpoint-box",
  pptx: "file-powerpoint-box",
  txt: "file-document-outline",
};

// Open a shared file with a fresh 60-second private link.
export async function openChatFile(path: string, name: string) {
  const link = await chatFileLink(path, name);
  if (Platform.OS === "web") window.open(link, "_blank", "noopener");
  else await Linking.openURL(link);
}

export function FileMessage({ m, mine }: { m: ChatMessage; mine: boolean }) {
  const info = m.stamp as FileInfo | null;
  const name = info?.name ?? "Document";
  const ext = (m.media_path ?? "").split(".").pop()?.toLowerCase() ?? "";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function openFile() {
    if (!m.media_path || busy) return;
    setBusy(true);
    setError(null);
    try {
      await openChatFile(m.media_path, name);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't open that file.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Pressable onPress={openFile} disabled={m.pending} style={[styles.file, mine && styles.fileMine]}>
      <View style={styles.fileIcon}>
        {busy ? (
          <ActivityIndicator color={colors.accent} />
        ) : (
          <MaterialCommunityIcons name={FILE_ICONS[ext] ?? "file-outline"} size={30} color={colors.accent} />
        )}
      </View>
      <View style={styles.fileBody}>
        <Text style={styles.fileName} numberOfLines={2}>
          {name}
        </Text>
        <Text style={styles.fileMeta}>
          {[ext.toUpperCase(), formatBytes(info?.size ?? null), m.pending ? "Sending..." : "Tap to open"].filter(Boolean).join(" · ")}
        </Text>
        {error ? <Text style={styles.saveError}>{error}</Text> : null}
      </View>
    </Pressable>
  );
}

function formatBytes(n: number | null): string {
  if (!n) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

const styles = StyleSheet.create({
  media: {
    borderRadius: radius.md,
    overflow: "hidden",
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
  },
  video: {
    backgroundColor: "#15121F",
  },
  play: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  videoLabel: {
    position: "absolute",
    bottom: spacing.sm,
    left: spacing.sm,
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
  },
  viewer: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.95)",
    alignItems: "center",
    justifyContent: "center",
  },
  full: {
    width: "100%",
    height: "85%",
  },
  close: {
    position: "absolute",
    top: 48,
    right: spacing.lg,
  },
  expired: {
    width: 200,
    height: 110,
    gap: 4,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: "dashed",
  },
  expiredText: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "800",
  },
  expiredSub: {
    color: colors.textMuted,
    fontSize: 11,
  },
  saveButton: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 4,
    marginTop: 6,
    paddingVertical: 4,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderColor: colors.accent,
    borderWidth: 1.5,
  },
  saveText: {
    color: colors.accent,
    fontSize: fontSize.sm,
    fontWeight: "800",
  },
  saveError: {
    color: colors.danger,
    fontSize: 11,
    marginTop: 2,
  },
  file: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    width: 250,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
  },
  fileMine: {
    borderColor: colors.accent,
  },
  fileIcon: {
    width: 46,
    height: 46,
    borderRadius: radius.md,
    backgroundColor: colors.accentSurface,
    alignItems: "center",
    justifyContent: "center",
  },
  fileBody: {
    flex: 1,
    gap: 2,
  },
  fileName: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  fileMeta: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "700",
  },
});
