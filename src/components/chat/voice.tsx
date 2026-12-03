import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, SlideInDown, useAnimatedStyle, useSharedValue, withRepeat, withTiming, ZoomIn } from "react-native-reanimated";

import { useMediaUrl } from "@/components/chat/media";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import type { ChatMessage, VoiceStamp } from "@/lib/chat";
import { seededRandom } from "@/lib/sticker-art";

const MAX_MS = 5 * 60 * 1000; // 5 minutes
const BARS = 28;

// "1:05"
export const clock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}`;

// Record a voice note: tap the mic to start, tap again to stop, then Send or
// throw it away. Stops by itself at 5 minutes.
export function VoiceRecorder({
  open,
  bottomSpace,
  onClose,
  onSend,
}: {
  open: boolean;
  bottomSpace: number;
  onClose: () => void;
  onSend: (uri: string, durationMs: number, contentType: string) => Promise<void>;
}) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const state = useAudioRecorderState(recorder, 200);
  const [done, setDone] = useState<{ uri: string; ms: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pulse = useSharedValue(1);
  const limit = useRef<ReturnType<typeof setTimeout> | null>(null);

  async function start() {
    setError(null);
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) {
      setError("Allow the microphone to record voice notes.");
      return;
    }
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    limit.current = setTimeout(() => void stop(), MAX_MS); // the 5-minute limit
    pulse.set(withRepeat(withTiming(1.25, { duration: 600 }), -1, true));
  }

  async function stop() {
    if (limit.current) clearTimeout(limit.current);
    const ms = recorder.getStatus().durationMillis; // read now (not from an older render)
    await recorder.stop();
    pulse.set(withTiming(1));
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }); // phones: back to loud playback
    if (recorder.uri && ms >= 500) setDone({ uri: recorder.uri, ms });
    else setError("That was too short. Hold on a little longer.");
  }

  const recording = state.isRecording;

  async function send() {
    if (!done) return;
    setBusy(true);
    try {
      await onSend(done.uri, done.ms, Platform.OS === "web" ? "audio/webm" : "audio/mp4");
      setDone(null);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't send the voice note.");
    } finally {
      setBusy(false);
    }
  }

  function close() {
    if (recording) void recorder.stop();
    setDone(null);
    setError(null);
    onClose();
  }

  const ring = useAnimatedStyle(() => ({ transform: [{ scale: pulse.get() }], opacity: 2 - pulse.get() * 1.2 }));

  return (
    <Modal visible={open} transparent animationType="none" statusBarTranslucent onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close}>
        {open ? (
          <Animated.View entering={SlideInDown.duration(240)} style={[styles.sheet, { paddingBottom: spacing.lg + bottomSpace }]}>
            <Pressable style={styles.center}>
              <Text style={styles.title}>Voice note</Text>
              <Text style={styles.timer}>{clock(done ? done.ms : state.durationMillis)}</Text>
              {done ? (
                <Animated.View entering={FadeIn} style={styles.row}>
                  <Pressable style={styles.ghost} onPress={() => setDone(null)} accessibilityLabel="Delete recording">
                    <MaterialCommunityIcons name="delete-outline" size={22} color={colors.danger} />
                  </Pressable>
                  <Pressable style={styles.sendBig} onPress={send} disabled={busy} accessibilityLabel="Send voice note">
                    {busy ? (
                      <ActivityIndicator color={colors.onAccent} />
                    ) : (
                      <MaterialCommunityIcons name="send" size={26} color={colors.onAccent} />
                    )}
                  </Pressable>
                </Animated.View>
              ) : (
                <View style={styles.micBox}>
                  <Animated.View style={[styles.micRing, ring]} />
                  <Pressable
                    style={[styles.mic, recording && styles.micOn]}
                    onPress={recording ? stop : start}
                    accessibilityLabel={recording ? "Stop recording" : "Start recording"}
                  >
                    <MaterialCommunityIcons name={recording ? "stop" : "microphone"} size={34} color={colors.onAccent} />
                  </Pressable>
                </View>
              )}
              <Text style={styles.hint}>
                {done ? "Send it, or delete and try again." : recording ? "Tap to stop" : "Tap to record (up to 5 minutes)"}
              </Text>
              {error ? <Text style={styles.error}>{error}</Text> : null}
            </Pressable>
          </Animated.View>
        ) : null}
      </Pressable>
    </Modal>
  );
}

// A voice note in the chat: play / pause, a little waveform that fills as it
// plays (its shape comes from the message id), and the length.
export function VoiceMessage({ m, mine, color }: { m: ChatMessage; mine: boolean; color?: string }) {
  const url = useMediaUrl(m.media_path);
  const player = useAudioPlayer(url ? { uri: url } : null);
  const status = useAudioPlayerStatus(player);
  const total = (m.stamp as VoiceStamp | null)?.duration_ms ?? 0;
  const at = status.currentTime * 1000;
  const played = total ? Math.min(1, at / total) : 0;
  const ink = color ?? (mine ? colors.onAccent : colors.text);

  useEffect(() => {
    if (status.didJustFinish) player.seekTo(0);
  }, [status.didJustFinish, player]);

  const rand = seededRandom(m.id);
  const heights = Array.from({ length: BARS }, () => 5 + rand() * 19);

  return (
    <View style={[styles.voice, mine ? styles.voiceMine : styles.voiceTheirs]}>
      <Pressable
        onPress={() => (status.playing ? player.pause() : player.play())}
        disabled={!url}
        hitSlop={6}
        accessibilityLabel={status.playing ? "Pause" : "Play voice note"}
      >
        {!url ? (
          <ActivityIndicator color={ink} />
        ) : (
          <Animated.View key={String(status.playing)} entering={ZoomIn.duration(160)}>
            <MaterialCommunityIcons name={status.playing ? "pause-circle" : "play-circle"} size={34} color={ink} />
          </Animated.View>
        )}
      </Pressable>
      <View style={styles.wave}>
        {heights.map((h, i) => (
          <View key={i} style={[styles.bar, { height: h, backgroundColor: ink, opacity: i / BARS <= played && played > 0 ? 1 : 0.35 }]} />
        ))}
      </View>
      <Text style={[styles.len, { color: ink }]}>{clock(status.playing || at > 0 ? at : total)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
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
  center: {
    alignItems: "center",
    gap: spacing.md,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "900",
  },
  timer: {
    color: colors.text,
    fontSize: 40,
    fontWeight: "900",
    fontVariant: ["tabular-nums"],
  },
  micBox: {
    width: 110,
    height: 110,
    alignItems: "center",
    justifyContent: "center",
  },
  micRing: {
    position: "absolute",
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.accent,
  },
  mic: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  micOn: {
    backgroundColor: colors.danger,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xl,
  },
  ghost: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  sendBig: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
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
  voice: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: radius.lg,
    minWidth: 220,
  },
  voiceMine: {
    backgroundColor: colors.accent,
  },
  voiceTheirs: {
    backgroundColor: colors.card,
  },
  wave: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    height: 26,
  },
  bar: {
    flex: 1,
    borderRadius: 2,
  },
  len: {
    fontSize: 12,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
});
