import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useVideoPlayer, VideoView } from "expo-video";
import { useEffect, useState } from "react";
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from "react-native";

import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { chatMediaUrl, type ChatMessage, type SnapStamp } from "@/lib/chat";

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
        {url ? <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} /> : <ActivityIndicator color={colors.accent} />}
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

function VideoPlayerModal({ url, onClose }: { url: string; onClose: () => void }) {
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

// Pitch Report: a photo stamped with turf + time + sky that disappears.
export function SnapMessage({ m, now }: { m: ChatMessage; now: number }) {
  const expired = !m.expires_at || new Date(m.expires_at).getTime() <= now;
  const url = useMediaUrl(expired ? null : m.media_path);
  const [open, setOpen] = useState(false);
  const left = m.expires_at ? Math.max(0, new Date(m.expires_at).getTime() - now) : 0;
  const leftText = left > 3600000 ? `${Math.round(left / 3600000)}h` : `${Math.max(1, Math.round(left / 60000))}m`;

  if (expired) {
    return (
      <View style={[styles.media, styles.expired]}>
        <MaterialCommunityIcons name="camera-off-outline" size={26} color={colors.textMuted} />
        <Text style={styles.expiredText}>Pitch Report expired</Text>
        {(m.stamp as SnapStamp | null)?.turf ? <Text style={styles.expiredSub}>{(m.stamp as SnapStamp).turf}</Text> : null}
      </View>
    );
  }
  return (
    <>
      <Pressable onPress={() => url && setOpen(true)} style={[styles.media, { width: 230, height: 300 }]}>
        {url ? <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <ActivityIndicator color={colors.accent} />}
        <Stamp m={m} leftText={leftText} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.viewer} onPress={() => setOpen(false)}>
          {url ? <Image source={{ uri: url }} style={styles.full} contentFit="contain" /> : null}
          <View style={styles.fullStamp}>
            <Stamp m={m} leftText={leftText} />
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

function Stamp({ m, leftText }: { m: ChatMessage; leftText: string }) {
  const stamp = m.stamp as SnapStamp | null;
  return (
    <View style={styles.stamp}>
      <Text style={styles.stampKicker}>PITCH REPORT</Text>
      {stamp?.turf ? (
        <Text style={styles.stampTurf} numberOfLines={1}>
          📍 {stamp.turf}
        </Text>
      ) : null}
      <Text style={styles.stampLine}>
        {stamp?.time} · {stamp?.sky}
      </Text>
      <Text style={styles.stampTimer}>⏳ disappears in {leftText}</Text>
    </View>
  );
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
  stamp: {
    position: "absolute",
    left: spacing.sm,
    right: spacing.sm,
    bottom: spacing.sm,
    backgroundColor: "rgba(11,11,11,0.72)",
    borderColor: "#C6FF00",
    borderWidth: 1.5,
    borderRadius: radius.md,
    padding: spacing.sm,
    gap: 1,
  },
  stampKicker: {
    color: "#C6FF00",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 2,
  },
  stampTurf: {
    color: "#FFFFFF",
    fontSize: fontSize.sm,
    fontWeight: "900",
  },
  stampLine: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
  },
  stampTimer: {
    color: "#C6FF00",
    fontSize: 10,
    fontWeight: "800",
  },
  fullStamp: {
    position: "absolute",
    left: spacing.lg,
    right: spacing.lg,
    bottom: 60,
    height: 110,
  },
});
