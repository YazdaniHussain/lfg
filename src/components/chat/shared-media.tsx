import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useState } from "react";
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { FILE_ICONS, openChatFile, useMediaUrl, VideoPlayerModal } from "@/components/chat/media";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import type { ChatMessage, FileInfo, SnapStamp } from "@/lib/chat";
import { formatDay } from "@/lib/time";

type Kind = "all" | "photo" | "video" | "file" | "snap";
const KINDS: { id: Kind; label: string }[] = [
  { id: "all", label: "All" },
  { id: "photo", label: "Photos" },
  { id: "video", label: "Videos" },
  { id: "file", label: "Files" },
  { id: "snap", label: "Pitch Reports" },
];

// Everything shared in a chat, newest first: photos, videos, files and
// Pitch Reports that someone saved. Tap to open.
export function SharedMedia({ items }: { items: ChatMessage[] }) {
  const [kind, setKind] = useState<Kind>("all");
  const [open, setOpen] = useState<ChatMessage | null>(null);
  const shown = kind === "all" ? items : items.filter((m) => m.kind === kind);

  return (
    <View style={styles.wrap}>
      <View style={styles.kinds}>
        {KINDS.map((k) => {
          const count = k.id === "all" ? items.length : items.filter((m) => m.kind === k.id).length;
          if (k.id !== "all" && count === 0) return null;
          return (
            <Pressable key={k.id} onPress={() => setKind(k.id)} style={[styles.chip, kind === k.id && styles.chipOn]}>
              <Text style={[styles.chipText, kind === k.id && styles.chipTextOn]}>
                {k.label} {count}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {shown.length === 0 ? (
        <Text style={styles.empty}>Photos, videos, files and saved Pitch Reports you share here show up in this grid.</Text>
      ) : (
        <View style={styles.grid}>
          {shown.map((m, i) => (
            <Animated.View key={m.id} entering={FadeIn.delay(Math.min(i, 12) * 30).duration(200)} style={styles.cell}>
              <Tile m={m} onOpen={() => setOpen(m)} />
            </Animated.View>
          ))}
        </View>
      )}

      {open ? <Viewer m={open} onClose={() => setOpen(null)} /> : null}
    </View>
  );
}

function Tile({ m, onOpen }: { m: ChatMessage; onOpen: () => void }) {
  const isPicture = m.kind === "photo" || m.kind === "snap";
  const url = useMediaUrl(isPicture ? m.media_path : null);
  const [error, setError] = useState(false);

  if (m.kind === "file") {
    const info = m.stamp as FileInfo | null;
    const ext = (m.media_path ?? "").split(".").pop()?.toLowerCase() ?? "";
    return (
      <Pressable
        style={[styles.tile, styles.fileTile]}
        onPress={() => m.media_path && openChatFile(m.media_path, info?.name ?? "Document").catch(() => setError(true))}
      >
        <MaterialCommunityIcons name={FILE_ICONS[ext] ?? "file-outline"} size={30} color={colors.accent} />
        <Text style={styles.fileName} numberOfLines={2}>
          {error ? "Couldn't open" : (info?.name ?? "Document")}
        </Text>
        <Text style={styles.date}>{formatDay(m.created_at)}</Text>
      </Pressable>
    );
  }
  return (
    <Pressable style={styles.tile} onPress={onOpen}>
      {m.kind === "video" ? (
        <View style={styles.videoTile}>
          <MaterialCommunityIcons name="play-circle" size={34} color="#FFFFFF" />
        </View>
      ) : url ? (
        <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
      ) : (
        <ActivityIndicator color={colors.accent} />
      )}
      {m.kind === "snap" ? (
        <View style={styles.badge}>
          <MaterialCommunityIcons name="pin" size={11} color="#0B0B0B" />
          <Text style={styles.badgeText} numberOfLines={1}>
            {(m.stamp as SnapStamp | null)?.turf ?? "Pitch Report"}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

// Full screen: a photo / Pitch Report, or the video player.
function Viewer({ m, onClose }: { m: ChatMessage; onClose: () => void }) {
  const url = useMediaUrl(m.media_path);
  if (m.kind === "video") return url ? <VideoPlayerModal url={url} onClose={onClose} /> : null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.viewer} onPress={onClose}>
        {url ? <Image source={{ uri: url }} style={styles.full} contentFit="contain" /> : <ActivityIndicator color={colors.accent} />}
        <Text style={styles.viewerDate}>{formatDay(m.created_at)}</Text>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.sm,
  },
  kinds: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
  },
  chip: {
    paddingVertical: 4,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.background,
  },
  chipOn: {
    backgroundColor: colors.accentSurface,
  },
  chipText: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
  chipTextOn: {
    color: colors.accent,
    fontWeight: "900",
  },
  empty: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    paddingVertical: spacing.md,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
  },
  cell: {
    width: "32.5%",
    aspectRatio: 1,
  },
  tile: {
    flex: 1,
    borderRadius: radius.sm,
    overflow: "hidden",
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
  },
  fileTile: {
    padding: spacing.xs,
    gap: 2,
    borderColor: colors.border,
    borderWidth: 1,
  },
  fileName: {
    color: colors.text,
    fontSize: 11,
    fontWeight: "800",
    textAlign: "center",
  },
  date: {
    color: colors.textMuted,
    fontSize: 10,
  },
  videoTile: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "#15121F",
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    left: 4,
    right: 4,
    bottom: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    backgroundColor: "#C6FF00",
    borderRadius: radius.pill,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  badgeText: {
    flex: 1,
    color: "#0B0B0B",
    fontSize: 9,
    fontWeight: "900",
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
  viewerDate: {
    color: "#FFFFFF",
    fontSize: fontSize.sm,
    marginTop: spacing.sm,
  },
});
