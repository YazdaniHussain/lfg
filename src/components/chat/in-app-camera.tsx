import { MaterialCommunityIcons } from "@expo/vector-icons";
import { CameraView, useCameraPermissions } from "expo-camera";
import { Image } from "expo-image";
import { useRef, useState } from "react";
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SnapFilterBar, SnapOverlaySwitch, type SnapFilterId } from "@/components/chat/snap-filters";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import type { SnapStamp } from "@/lib/chat";
import { tapLight } from "@/lib/haptics";

export type Shot = { uri: string; width: number; height: number };

type Props = {
  open: boolean;
  mode: "photo" | "snap"; // snap = Pitch Report (shows the stamp)
  stamp?: SnapStamp; // the Pitch Report stamp (turf, time, sky) to preview
  onClose: () => void;
  onUse: (shot: Shot, filter: SnapFilterId) => void;
};

// A camera INSIDE LFG (like Snapchat), instead of opening the phone's camera
// app. The app never goes to the background, so Android has nothing to
// close: no restart, no lost photo. Shoot -> preview -> Send or Retake.
export function InAppCamera({ open, mode, stamp, onClose, onUse }: Props) {
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [facing, setFacing] = useState<"back" | "front">("back");
  const [shot, setShot] = useState<Shot | null>(null);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<SnapFilterId>("normal"); // Pitch Report filter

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
            {mode === "snap" ? <SnapLayer filter={filter} stamp={stamp} bottomSpace={insets.bottom} onChange={setFilter} /> : null}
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
                  onUse(s, filter);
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
            {mode === "snap" ? <SnapLayer filter={filter} stamp={stamp} bottomSpace={insets.bottom} onChange={setFilter} /> : null}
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

// Pitch Report: the filter drawn over the camera / photo (it fades in when
// you switch) + the filter bar just above the buttons.
function SnapLayer(props: { filter: SnapFilterId; stamp?: SnapStamp; bottomSpace: number; onChange: (f: SnapFilterId) => void }) {
  const text = {
    turf: props.stamp?.turf ?? null,
    line: props.stamp ? `${props.stamp.time} · ${props.stamp.sky}` : "Stamped with turf, time and sky",
    timer: "⏳ disappears after the game (or 3 h)",
  };
  return (
    <>
      <SnapOverlaySwitch filter={props.filter} text={text} big stampBottom={props.bottomSpace + 170} />
      <View style={[styles.filters, { bottom: props.bottomSpace + 120 }]}>
        <SnapFilterBar value={props.filter} onChange={props.onChange} />
      </View>
    </>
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
  filters: {
    position: "absolute",
    left: 0,
    right: 0,
  },
});
