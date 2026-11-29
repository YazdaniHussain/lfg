import { MaterialCommunityIcons } from "@expo/vector-icons";
import { CameraView, useCameraPermissions } from "expo-camera";
import { Image } from "expo-image";
import { useRef, useState } from "react";
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { tapLight } from "@/lib/haptics";

export type Shot = { uri: string; width: number; height: number };

type Props = {
  open: boolean;
  mode: "photo" | "snap"; // snap = Pitch Report (shows the stamp)
  stampPreview?: string; // e.g. "Red Soil · 6:45 PM · Night"
  onClose: () => void;
  onUse: (shot: Shot) => void;
};

// A camera INSIDE LFG (like Snapchat), instead of opening the phone's camera
// app. The app never goes to the background, so Android has nothing to
// close: no restart, no lost photo. Shoot -> preview -> Send or Retake.
export function InAppCamera({ open, mode, stampPreview, onClose, onUse }: Props) {
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [facing, setFacing] = useState<"back" | "front">("back");
  const [shot, setShot] = useState<Shot | null>(null);
  const [busy, setBusy] = useState(false);

  async function snap() {
    if (!camera.current || busy) return;
    tapLight();
    setBusy(true);
    try {
      const pic = await camera.current.takePictureAsync({ quality: 0.85 });
      if (pic) setShot({ uri: pic.uri, width: pic.width, height: pic.height });
    } finally {
      setBusy(false);
    }
  }

  function close() {
    setShot(null);
    onClose();
  }

  return (
    <Modal visible={open} animationType="fade" statusBarTranslucent onRequestClose={close}>
      <View style={styles.screen}>
        {!permission ? (
          <ActivityIndicator color={colors.accent} style={styles.centre} />
        ) : !permission.granted ? (
          <View style={[styles.centre, styles.ask]}>
            <MaterialCommunityIcons name="camera-outline" size={48} color="#FFFFFF" />
            <Text style={styles.askText}>LFG needs the camera to take {mode === "snap" ? "Pitch Reports" : "photos"}.</Text>
            <Pressable style={styles.askButton} onPress={requestPermission}>
              <Text style={styles.askButtonText}>Allow camera</Text>
            </Pressable>
            <Pressable onPress={close} hitSlop={10}>
              <Text style={styles.cancel}>Not now</Text>
            </Pressable>
          </View>
        ) : shot ? (
          // Preview: Send or Retake
          <Animated.View entering={FadeIn.duration(200)} style={StyleSheet.absoluteFill}>
            <Image source={{ uri: shot.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
            {mode === "snap" ? <StampPreview text={stampPreview} /> : null}
            <View style={[styles.bottom, { paddingBottom: insets.bottom + spacing.xl }]}>
              <Pressable style={styles.secondary} onPress={() => setShot(null)}>
                <MaterialCommunityIcons name="camera-retake-outline" size={22} color="#FFFFFF" />
                <Text style={styles.secondaryText}>Retake</Text>
              </Pressable>
              <Pressable
                style={styles.send}
                onPress={() => {
                  const s = shot;
                  setShot(null);
                  onUse(s);
                }}
              >
                <Text style={styles.sendText}>Send</Text>
                <MaterialCommunityIcons name="send" size={18} color="#0B0B0B" />
              </Pressable>
            </View>
          </Animated.View>
        ) : (
          <>
            <CameraView ref={camera} style={StyleSheet.absoluteFill} facing={facing} />
            {mode === "snap" ? <StampPreview text={stampPreview} /> : null}
            <View style={[styles.top, { paddingTop: insets.top + spacing.md }]}>
              <Pressable onPress={close} hitSlop={12}>
                <MaterialCommunityIcons name="close" size={28} color="#FFFFFF" />
              </Pressable>
              <Text style={styles.title}>{mode === "snap" ? "Pitch Report" : "Camera"}</Text>
              <Pressable onPress={() => setFacing((f) => (f === "back" ? "front" : "back"))} hitSlop={12}>
                <MaterialCommunityIcons name="camera-flip-outline" size={28} color="#FFFFFF" />
              </Pressable>
            </View>
            <View style={[styles.bottom, styles.bottomCenter, { paddingBottom: insets.bottom + spacing.xl }]}>
              <Pressable onPress={snap} disabled={busy} accessibilityLabel="Take photo">
                <Animated.View entering={ZoomIn.duration(250)} style={styles.shutter}>
                  {busy ? <ActivityIndicator color="#0B0B0B" /> : <View style={styles.shutterInner} />}
                </Animated.View>
              </Pressable>
            </View>
          </>
        )}
      </View>
    </Modal>
  );
}

function StampPreview({ text }: { text?: string }) {
  return (
    <View style={styles.stamp} pointerEvents="none">
      <Text style={styles.stampKicker}>PITCH REPORT</Text>
      <Text style={styles.stampText}>{text ?? "Stamped with turf, time and sky"}</Text>
      <Text style={styles.stampTimer}>⏳ disappears after the game</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#000000",
  },
  centre: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  ask: {
    gap: spacing.md,
    padding: spacing.xl,
  },
  askText: {
    color: "#FFFFFF",
    fontSize: fontSize.md,
    textAlign: "center",
  },
  askButton: {
    backgroundColor: "#C6FF00",
    borderRadius: radius.pill,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
  },
  askButtonText: {
    color: "#0B0B0B",
    fontWeight: "900",
  },
  cancel: {
    color: "rgba(255,255,255,0.7)",
    fontWeight: "700",
  },
  top: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
  },
  title: {
    color: "#FFFFFF",
    fontSize: fontSize.lg,
    fontWeight: "900",
  },
  bottom: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.xl,
  },
  bottomCenter: {
    justifyContent: "center",
  },
  shutter: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 5,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  shutterInner: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: "#C6FF00",
  },
  secondary: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: "rgba(0,0,0,0.55)",
    borderRadius: radius.pill,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  secondaryText: {
    color: "#FFFFFF",
    fontWeight: "800",
  },
  send: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: "#C6FF00",
    borderRadius: radius.pill,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
  },
  sendText: {
    color: "#0B0B0B",
    fontWeight: "900",
    fontSize: fontSize.md,
  },
  stamp: {
    position: "absolute",
    left: spacing.lg,
    right: spacing.lg,
    bottom: 150,
    backgroundColor: "rgba(11,11,11,0.72)",
    borderColor: "#C6FF00",
    borderWidth: 1.5,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 2,
  },
  stampKicker: {
    color: "#C6FF00",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 2,
  },
  stampText: {
    color: "#FFFFFF",
    fontSize: fontSize.md,
    fontWeight: "900",
  },
  stampTimer: {
    color: "#C6FF00",
    fontSize: 11,
    fontWeight: "800",
  },
});
