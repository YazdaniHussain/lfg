import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { ComponentProps, ReactNode } from "react";
import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withRepeat, withTiming, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar } from "@/components/avatar";
import { RemoteAudio, RtcVideo } from "@/components/call/rtc-video";
import { colors, fontSize, spacing } from "@/constants/theme";
import { useCalls } from "@/lib/calls";

type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];

// The full-screen call: incoming (Accept / Decline), ringing, connecting,
// live (timer, mute, camera, flip, hang up) and "Call ended".
export function CallScreen() {
  const call = useCalls();
  const insets = useSafeAreaInsets();
  const a = call.active;
  const [now, setNow] = useState(() => Date.now());

  // The call timer ticks once a second while live.
  const live = a?.phase === "live";
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [live]);

  if (!a) return null;
  const video = a.row.kind === "video";
  const showRemoteVideo = video && call.remote && a.phase === "live";

  const status =
    a.phase === "incoming"
      ? `Incoming ${a.row.kind} call`
      : a.phase === "outgoing"
        ? "Ringing..."
        : a.phase === "connecting"
          ? "Connecting..."
          : a.phase === "live"
            ? clock(now - (a.liveSince ?? now))
            : (a.endedText ?? "Call ended");

  return (
    <Modal visible transparent={false} animationType="fade" statusBarTranslucent onRequestClose={() => {}}>
      <View style={styles.screen}>
        {/* the other person's video fills the screen; otherwise a glowing avatar */}
        {showRemoteVideo && call.remote ? <RtcVideo stream={call.remote} style={StyleSheet.absoluteFill} /> : <Glow />}
        {!video && call.remote ? <RemoteAudio stream={call.remote} /> : null}

        <View style={[styles.top, { paddingTop: insets.top + spacing.xl }]}>
          {!showRemoteVideo ? (
            <Animated.View entering={ZoomIn.duration(350)}>
              <Pulse ringing={a.phase === "incoming" || a.phase === "outgoing"}>
                <Avatar path={a.who.avatar_path} name={a.who.title.replace(/^@/, "")} size={120} />
              </Pulse>
            </Animated.View>
          ) : null}
          <Animated.Text entering={FadeInDown.delay(100).duration(300)} style={styles.name} numberOfLines={1}>
            {a.who.title}
          </Animated.Text>
          <Text style={[styles.status, a.phase === "ended" && styles.statusEnded]}>{status}</Text>
          <View style={styles.private}>
            <MaterialCommunityIcons name="shield-lock-outline" size={13} color="rgba(255,255,255,0.7)" />
            <Text style={styles.privateText}>LFG call · no phone numbers shared</Text>
          </View>
        </View>

        {/* my own camera, small in the corner */}
        {video && call.local && !call.cameraOff && a.phase !== "ended" ? (
          <Animated.View entering={FadeIn.duration(300)} style={[styles.selfView, { top: insets.top + spacing.lg }]}>
            <RtcVideo stream={call.local} mirror onTop style={StyleSheet.absoluteFill} />
          </Animated.View>
        ) : null}

        <View style={[styles.bottom, { paddingBottom: insets.bottom + spacing.xl }]}>
          {a.phase === "incoming" ? (
            <>
              {call.unavailable ? <Text style={styles.note}>{call.unavailable}</Text> : null}
              <View style={styles.row}>
                <RoundButton icon="phone-hangup" label="Decline" color="#FF3B4E" onPress={call.decline} />
                {!call.unavailable ? (
                  <RoundButton icon={video ? "video" : "phone"} label="Accept" color="#22C55E" onPress={call.accept} />
                ) : null}
              </View>
            </>
          ) : a.phase !== "ended" ? (
            <View style={styles.row}>
              <RoundButton icon={call.muted ? "microphone-off" : "microphone"} label={call.muted ? "Unmute" : "Mute"} on={call.muted} onPress={call.toggleMute} />
              {video ? (
                <RoundButton icon={call.cameraOff ? "video-off" : "video"} label={call.cameraOff ? "Camera on" : "Camera off"} on={call.cameraOff} onPress={call.toggleCamera} />
              ) : null}
              {video ? <RoundButton icon="camera-flip-outline" label="Flip" onPress={call.flipCamera} /> : null}
              <RoundButton icon="phone-hangup" label="End" color="#FF3B4E" onPress={call.hangUp} />
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

function clock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

// Soft glowing circles behind the avatar (voice calls, ringing).
function Glow() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <View style={[styles.glow, styles.glowA]} />
      <View style={[styles.glow, styles.glowB]} />
    </View>
  );
}

// Rings pulse out from the avatar while it's ringing.
function Pulse({ ringing, children }: { ringing: boolean; children: ReactNode }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(ringing ? withRepeat(withTiming(1, { duration: 1400, easing: Easing.out(Easing.quad) }), -1, false) : 0);
  }, [ringing, t]);
  const ring = useAnimatedStyle(() => ({
    opacity: ringing ? 0.6 * (1 - t.get()) : 0,
    transform: [{ scale: 1 + t.get() * 0.7 }],
  }));
  return (
    <View style={styles.pulse}>
      <Animated.View style={[styles.ring, ring]} />
      {children}
    </View>
  );
}

function RoundButton({ icon, label, onPress, color, on }: { icon: IconName; label: string; onPress: () => void; color?: string; on?: boolean }) {
  return (
    <Pressable onPress={onPress} style={styles.button} accessibilityLabel={label}>
      {({ pressed }) => (
        <>
          <View style={[styles.circle, color ? { backgroundColor: color } : on && styles.circleOn, pressed && styles.pressed]}>
            <MaterialCommunityIcons name={icon} size={28} color={on && !color ? "#0B0B0B" : "#FFFFFF"} />
          </View>
          <Text style={styles.buttonText}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#07070A",
  },
  glow: {
    position: "absolute",
    borderRadius: 999,
  },
  glowA: {
    width: 420,
    height: 420,
    top: -80,
    left: -120,
    backgroundColor: colors.accent,
    opacity: 0.12,
  },
  glowB: {
    width: 380,
    height: 380,
    bottom: -60,
    right: -140,
    backgroundColor: "#7A5CFF",
    opacity: 0.14,
  },
  top: {
    alignItems: "center",
    gap: 6,
    paddingHorizontal: spacing.lg,
  },
  pulse: {
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.md,
  },
  ring: {
    position: "absolute",
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 3,
    borderColor: colors.accent,
  },
  name: {
    color: "#FFFFFF",
    fontSize: fontSize.xl,
    fontWeight: "900",
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowRadius: 6,
  },
  status: {
    color: "rgba(255,255,255,0.85)",
    fontSize: fontSize.md,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  statusEnded: {
    color: "#FF8A95",
  },
  private: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 2,
  },
  privateText: {
    color: "rgba(255,255,255,0.7)",
    fontSize: 11,
  },
  selfView: {
    position: "absolute",
    right: spacing.lg,
    width: 104,
    height: 150,
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.6)",
  },
  bottom: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  row: {
    flexDirection: "row",
    justifyContent: "center",
    gap: spacing.xl,
  },
  note: {
    color: "#FFFFFF",
    fontSize: fontSize.sm,
    textAlign: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: 12,
    padding: spacing.md,
  },
  button: {
    alignItems: "center",
    gap: 6,
  },
  circle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  circleOn: {
    backgroundColor: "#FFFFFF",
  },
  pressed: {
    transform: [{ scale: 0.92 }],
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
});
