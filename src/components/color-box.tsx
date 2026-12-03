import { useRef, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import { radius, spacing } from "@/constants/theme";

const BOX_H = 210;

// hue 0-360, saturation and lightness in % -> "#RRGGBB"
export function hsl(h: number, sat: number, light: number) {
  const s2 = sat / 100;
  const l2 = light / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s2 * Math.min(l2, 1 - l2);
  const f = (n: number) => l2 - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return `#${[f(0), f(8), f(4)]
    .map((x) =>
      Math.round(x * 255)
        .toString(16)
        .padStart(2, "0")
    )
    .join("")}`.toUpperCase();
}

// The colour at a spot in the box: left -> right = red ... red (every hue),
// top -> bottom = light -> dark shade of it.
const colorAt = (fx: number, fy: number) => hsl(Math.round(fx * 360) % 360, 100, Math.round(96 - fy * 92));

// A rectangle of every colour; drag the pin to choose. Opened by long-pressing
// a colour dot (or the rainbow dot) in any drawing tool.
export function ColorBoxSheet({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (color: string) => void }) {
  const [w, setW] = useState(1);
  const [pin, setPin] = useState({ fx: 0.33, fy: 0.45 });
  const origin = useRef({ x: 0, y: 0 }); // the box's corner on screen
  const color = colorAt(pin.fx, pin.fy);

  const move = (x: number, y: number) => setPin({ fx: Math.max(0, Math.min(1, x / w)), fy: Math.max(0, Math.min(1, y / BOX_H)) });

  return (
    <Modal visible={open} transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        {open ? (
          <Animated.View entering={FadeInDown.duration(200)} style={styles.card}>
            <Pressable style={styles.gap}>
              <View style={styles.head}>
                <Text style={styles.title}>Pick any colour</Text>
                <View style={[styles.swatch, { backgroundColor: color }]} />
                <Text style={styles.hex}>{color}</Text>
              </View>
              <View
                style={styles.box}
                onLayout={(e) => setW(e.nativeEvent.layout.width)}
                onStartShouldSetResponder={() => true}
                onMoveShouldSetResponder={() => true}
                // measure from the box's own corner (page position), whatever is under the finger
                onResponderGrant={(e) => {
                  origin.current = { x: e.nativeEvent.pageX - e.nativeEvent.locationX, y: e.nativeEvent.pageY - e.nativeEvent.locationY };
                  move(e.nativeEvent.locationX, e.nativeEvent.locationY);
                }}
                onResponderMove={(e) => move(e.nativeEvent.pageX - origin.current.x, e.nativeEvent.pageY - origin.current.y)}
                onResponderTerminationRequest={() => false}
              >
                <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" pointerEvents="none">
                  <Defs>
                    <LinearGradient id="cb-hue" x1="0" y1="0" x2="1" y2="0">
                      {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330, 360].map((h) => (
                        <Stop key={h} offset={String(h / 360)} stopColor={hsl(h % 360, 100, 50)} />
                      ))}
                    </LinearGradient>
                    <LinearGradient id="cb-shade" x1="0" y1="0" x2="0" y2="1">
                      <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.92} />
                      <Stop offset="0.5" stopColor="#FFFFFF" stopOpacity={0} />
                      <Stop offset="0.5" stopColor="#000000" stopOpacity={0} />
                      <Stop offset="1" stopColor="#000000" stopOpacity={0.92} />
                    </LinearGradient>
                  </Defs>
                  <Rect width="100%" height="100%" fill="url(#cb-hue)" />
                  <Rect width="100%" height="100%" fill="url(#cb-shade)" />
                </Svg>
                <Animated.View
                  entering={FadeIn}
                  pointerEvents="none"
                  style={[styles.pin, { left: pin.fx * w - 14, top: pin.fy * BOX_H - 14, backgroundColor: color }]}
                />
              </View>
              <Pressable
                style={[styles.use, { backgroundColor: color }]}
                onPress={() => {
                  onPick(color);
                  onClose();
                }}
              >
                <Text style={[styles.useText, { color: pin.fy < 0.45 ? "#000000" : "#FFFFFF" }]}>Use this colour</Text>
              </Pressable>
            </Pressable>
          </Animated.View>
        ) : null}
      </Pressable>
    </Modal>
  );
}

// The rainbow dot at the end of a colour row: tap = the box.
export function RainbowDot({ onPress, size = 24 }: { onPress: () => void; size?: number }) {
  return (
    <Pressable onPress={onPress} hitSlop={4} accessibilityLabel="Pick any colour">
      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id="rb-dot" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#FF3B3B" />
            <Stop offset="0.33" stopColor="#FFD400" />
            <Stop offset="0.66" stopColor="#3DE0FF" />
            <Stop offset="1" stopColor="#B65CFF" />
          </LinearGradient>
        </Defs>
        <Rect width={size} height={size} rx={size / 2} fill="url(#rb-dot)" stroke="#FFFFFF" strokeWidth={2} />
      </Svg>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "center",
    padding: spacing.lg,
  },
  card: {
    backgroundColor: "#16161A",
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  gap: {
    gap: spacing.md,
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  title: {
    flex: 1,
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: 16,
  },
  swatch: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  hex: {
    color: "rgba(255,255,255,0.7)",
    fontSize: 12,
    fontWeight: "700",
    width: 64,
  },
  box: {
    height: BOX_H,
    borderRadius: radius.md,
    overflow: "hidden",
  },
  pin: {
    position: "absolute",
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 3,
    borderColor: "#FFFFFF",
    shadowColor: "#000000",
    shadowOpacity: 0.5,
    shadowRadius: 4,
    elevation: 4,
  },
  use: {
    borderRadius: radius.pill,
    paddingVertical: spacing.md,
    alignItems: "center",
  },
  useText: {
    fontWeight: "900",
  },
});
