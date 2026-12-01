import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, { FadeIn, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Text as SvgText } from "react-native-svg";

import { InAppCamera } from "@/components/chat/in-app-camera";
import { colors, fontSize, noFocusRing, radius, spacing } from "@/constants/theme";
import type { PhotoStickerStyle } from "@/lib/chat";

const SHAPES: { id: PhotoStickerStyle["shape"]; label: string }[] = [
  { id: "circle", label: "Circle" },
  { id: "rounded", label: "Rounded" },
  { id: "diecut", label: "Die-cut" },
];

// The sticker look, drawn over a square photo: shape, white border, hard
// shadow, and classic meme text (white with a black outline).
export function PhotoStickerFace({ uri, look, size }: { uri: string | null; look: PhotoStickerStyle; size: number }) {
  const round = look.shape === "circle" ? size / 2 : look.shape === "rounded" ? size * 0.2 : size * 0.12;
  const border = look.shape === "diecut" ? size * 0.06 : size * 0.04;
  const font = size * 0.12;
  return (
    <View style={{ width: size, height: size, transform: [{ rotate: look.shape === "diecut" ? "-4deg" : "0deg" }] }}>
      <View
        style={[
          StyleSheet.absoluteFill,
          { borderRadius: round, backgroundColor: "#0B0B0B", transform: [{ translateX: size * 0.035 }, { translateY: size * 0.035 }] },
        ]}
      />
      <View
        style={[
          StyleSheet.absoluteFill,
          { borderRadius: round, borderWidth: border, borderColor: "#FFFFFF", overflow: "hidden", backgroundColor: "#222" },
        ]}
      >
        {uri ? (
          <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
        ) : (
          <ActivityIndicator color="#C6FF00" style={styles.centre} />
        )}
      </View>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill} pointerEvents="none">
        {look.top ? (
          <MemeText x={size / 2} y={size * 0.2} size={font}>
            {look.top}
          </MemeText>
        ) : null}
        {look.bottom ? (
          <MemeText x={size / 2} y={size * 0.9} size={font}>
            {look.bottom}
          </MemeText>
        ) : null}
      </Svg>
    </View>
  );
}

function MemeText({ x, y, size, children }: { x: number; y: number; size: number; children: string }) {
  const common = { x, y, fontSize: size, fontWeight: "900" as const, textAnchor: "middle" as const, letterSpacing: 0.5 };
  return (
    <>
      <SvgText {...common} fill="#000000" stroke="#000000" strokeWidth={size * 0.22} strokeLinejoin="round">
        {children}
      </SvgText>
      <SvgText {...common} fill="#FFFFFF">
        {children}
      </SvgText>
    </>
  );
}

// Make a sticker from a photo: pick or shoot -> shape -> meme text -> send.
export function PhotoStickerMaker({
  open,
  onClose,
  onSend,
}: {
  open: boolean;
  onClose: () => void;
  onSend: (photoUri: string, look: PhotoStickerStyle) => void;
}) {
  const insets = useSafeAreaInsets();
  const [uri, setUri] = useState<string | null>(null);
  const [look, setLook] = useState<PhotoStickerStyle>({ shape: "diecut", top: "", bottom: "" });
  const [camera, setCamera] = useState(false);
  const [busy, setBusy] = useState(false);

  // Crop to a centred square, 600 px: small to send, sharp in a chat.
  async function prepareImage(source: string, w: number, h: number) {
    setBusy(true);
    try {
      const side = Math.min(w, h);
      const ctx = ImageManipulator.manipulate(source);
      ctx.crop({ originX: (w - side) / 2, originY: (h - side) / 2, width: side, height: side });
      ctx.resize({ width: 600, height: 600 });
      const img = await ctx.renderAsync();
      const saved = await img.saveAsync({ compress: 0.85, format: SaveFormat.JPEG });
      setUri(saved.uri);
    } finally {
      setBusy(false);
    }
  }

  async function pick() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1 });
    if (!r.canceled) await prepareImage(r.assets[0].uri, r.assets[0].width, r.assets[0].height);
  }

  function close() {
    setUri(null);
    setLook({ shape: "diecut", top: "", bottom: "" });
    onClose();
  }

  return (
    <Modal visible={open} animationType="fade" transparent statusBarTranslucent onRequestClose={close}>
      <View style={[styles.screen, { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing.md }]}>
        <View style={styles.topBar}>
          <Pressable onPress={close} hitSlop={10}>
            <MaterialCommunityIcons name="close" size={26} color="#FFFFFF" />
          </Pressable>
          <Text style={styles.title}>Photo sticker</Text>
          <View style={{ width: 26 }} />
        </View>

        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {!uri ? (
            <Animated.View entering={FadeIn.duration(250)} style={styles.choose}>
              {busy ? <ActivityIndicator color="#C6FF00" /> : null}
              <Text style={styles.lead}>Turn any photo into a sticker: your mate&apos;s face, a wild save, the turf at night.</Text>
              <Pressable style={styles.bigButton} onPress={pick}>
                <MaterialCommunityIcons name="image-outline" size={22} color="#0B0B0B" />
                <Text style={styles.bigButtonText}>Pick a photo</Text>
              </Pressable>
              <Pressable style={[styles.bigButton, styles.bigGhost]} onPress={() => setCamera(true)}>
                <MaterialCommunityIcons name="camera-outline" size={22} color="#C6FF00" />
                <Text style={[styles.bigButtonText, styles.ghostText]}>Take a photo</Text>
              </Pressable>
            </Animated.View>
          ) : (
            <>
              <Animated.View entering={ZoomIn.duration(250)} style={styles.preview}>
                <PhotoStickerFace uri={uri} look={look} size={240} />
              </Animated.View>
              <View style={styles.chips}>
                {SHAPES.map((s) => (
                  <Pressable
                    key={s.id}
                    onPress={() => setLook((l) => ({ ...l, shape: s.id }))}
                    style={[styles.chip, look.shape === s.id && styles.chipOn]}
                  >
                    <Text style={[styles.chipText, look.shape === s.id && styles.chipTextOn]}>{s.label}</Text>
                  </Pressable>
                ))}
              </View>
              <TextInput
                value={look.top}
                onChangeText={(t) => setLook((l) => ({ ...l, top: t.toUpperCase().slice(0, 22) }))}
                placeholder="TOP TEXT (optional)"
                placeholderTextColor="rgba(255,255,255,0.4)"
                style={[styles.input, noFocusRing]}
              />
              <TextInput
                value={look.bottom}
                onChangeText={(t) => setLook((l) => ({ ...l, bottom: t.toUpperCase().slice(0, 22) }))}
                placeholder="BOTTOM TEXT (optional)"
                placeholderTextColor="rgba(255,255,255,0.4)"
                style={[styles.input, noFocusRing]}
              />
              <View style={styles.row}>
                <Pressable style={[styles.bigButton, styles.bigGhost, styles.flex1]} onPress={() => setUri(null)}>
                  <Text style={[styles.bigButtonText, styles.ghostText]}>Change photo</Text>
                </Pressable>
                <Pressable
                  style={[styles.bigButton, styles.flex1]}
                  onPress={() => {
                    const u = uri;
                    const l = { ...look, top: look.top?.trim() || undefined, bottom: look.bottom?.trim() || undefined };
                    close();
                    onSend(u, l);
                  }}
                >
                  <Text style={styles.bigButtonText}>Send sticker</Text>
                  <MaterialCommunityIcons name="send" size={18} color="#0B0B0B" />
                </Pressable>
              </View>
            </>
          )}
        </ScrollView>
      </View>
      <InAppCamera
        open={camera}
        mode="photo"
        onClose={() => setCamera(false)}
        onUse={(shot) => {
          setCamera(false);
          prepareImage(shot.uri, shot.width, shot.height);
        }}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  centre: {
    flex: 1,
  },
  screen: {
    flex: 1,
    backgroundColor: "rgba(6,6,10,0.97)",
    paddingHorizontal: spacing.lg,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.md,
  },
  title: {
    color: "#FFFFFF",
    fontSize: fontSize.lg,
    fontWeight: "900",
  },
  body: {
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
  choose: {
    gap: spacing.md,
    marginTop: spacing.xl,
  },
  lead: {
    color: "rgba(255,255,255,0.75)",
    fontSize: fontSize.md,
    textAlign: "center",
  },
  bigButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    backgroundColor: "#C6FF00",
    borderRadius: radius.pill,
    paddingVertical: spacing.md,
  },
  bigGhost: {
    backgroundColor: "transparent",
    borderColor: "#C6FF00",
    borderWidth: 1.5,
  },
  bigButtonText: {
    color: "#0B0B0B",
    fontWeight: "900",
    fontSize: fontSize.md,
  },
  ghostText: {
    color: "#C6FF00",
  },
  preview: {
    alignItems: "center",
    paddingVertical: spacing.lg,
  },
  chips: {
    flexDirection: "row",
    justifyContent: "center",
    gap: spacing.sm,
  },
  chip: {
    paddingVertical: 6,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderColor: "rgba(255,255,255,0.3)",
    borderWidth: 1.5,
  },
  chipOn: {
    backgroundColor: "#C6FF00",
    borderColor: "#C6FF00",
  },
  chipText: {
    color: "#FFFFFF",
    fontWeight: "700",
  },
  chipTextOn: {
    color: "#0B0B0B",
    fontWeight: "900",
  },
  input: {
    color: "#FFFFFF",
    fontSize: fontSize.md,
    fontWeight: "800",
    borderColor: "rgba(255,255,255,0.25)",
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.card,
  },
  row: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  flex1: {
    flex: 1,
  },
});
