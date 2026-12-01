import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import Animated, { Easing, FadeIn, SlideInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path, Rect } from "react-native-svg";

import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import type { Stroke } from "@/lib/chat";
import { tapLight } from "@/lib/haptics";

// Drawings are sent as their strokes (not as an image): small, sharp at any
// size, and redrawn the same on every phone. Points are stored in a
// 1000 x 1000 square.
const SIZE = 1000;
const MAX_POINTS = 4000; // keeps a drawing small (the database limits its size)
const PALETTE = ["#FFFFFF", "#C6FF00", "#FF4FD8", "#3DF2FF", "#FFD54A", "#FF5C5C", "#0B0B0B"];
const WIDTHS = [8, 18, 34];

function pathOf(points: number[]) {
  if (points.length < 2) return "";
  let d = `M ${points[0]} ${points[1]}`;
  if (points.length === 2) d += ` L ${points[0] + 0.1} ${points[1]}`; // a dot
  for (let i = 2; i < points.length; i += 2) d += ` L ${points[i]} ${points[i + 1]}`;
  return d;
}

// A sent drawing, redrawn from its strokes.
export function DrawingView({ strokes, size }: { strokes: Stroke[]; size: number }) {
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${SIZE} ${SIZE}`}>
      <Rect x={0} y={0} width={SIZE} height={SIZE} rx={60} fill="#15121F" />
      {strokes.map((s, i) => (
        <Path
          key={i}
          d={pathOf(s.points)}
          stroke={s.color}
          strokeWidth={s.width}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      ))}
    </Svg>
  );
}

// Full-screen canvas: draw with a finger (or mouse), pick colour and brush,
// undo, clear, send.
export function DrawingCanvas({ open, onClose, onSend }: { open: boolean; onClose: () => void; onSend: (strokes: Stroke[]) => void }) {
  const insets = useSafeAreaInsets();
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [current, setCurrent] = useState<Stroke | null>(null);
  const [color, setColor] = useState(PALETTE[1]);
  const [width, setWidth] = useState(WIDTHS[1]);
  const [canvasSize, setCanvasSize] = useState(300); // on-screen size (for drawing)
  const box = useRef({ size: 300 }); // the same, for the touch handler
  const live = useRef<Stroke | null>(null);
  const settings = useRef({ color, width });
  useEffect(() => {
    settings.current = { color, width };
  }, [color, width]);
  const total = strokes.reduce((n, s) => n + s.points.length / 2, 0);

  const toCanvas = (x: number, y: number) => [
    Math.round(Math.max(0, Math.min(SIZE, (x / box.current.size) * SIZE))),
    Math.round(Math.max(0, Math.min(SIZE, (y / box.current.size) * SIZE))),
  ];

  // Touch handling with React Native's responder props (the same system
  // PanResponder uses): start a stroke, add points, finish it.
  function start(x: number, y: number) {
    live.current = { color: settings.current.color, width: settings.current.width, points: toCanvas(x, y) };
    setCurrent({ ...live.current });
  }
  function move(x: number, y: number) {
    if (!live.current) return;
    const [px, py] = toCanvas(x, y);
    const pts = live.current.points;
    // Skip points that barely moved: smoother lines, smaller drawings.
    if (Math.abs(pts[pts.length - 2] - px) + Math.abs(pts[pts.length - 1] - py) < 6) return;
    pts.push(px, py);
    setCurrent({ ...live.current, points: [...pts] });
  }
  function end() {
    const done = live.current;
    live.current = null;
    setCurrent(null);
    if (done) setStrokes((list) => [...list, done]);
  }

  function onLayout(e: LayoutChangeEvent) {
    box.current.size = e.nativeEvent.layout.width;
    setCanvasSize(e.nativeEvent.layout.width);
  }

  function close() {
    setStrokes([]);
    onClose();
  }

  function send() {
    if (strokes.length === 0) return;
    tapLight();
    onSend(strokes);
    setStrokes([]);
  }

  const shown = current ? [...strokes, current] : strokes;
  const tooBig = total > MAX_POINTS;

  return (
    <Modal visible={open} animationType="fade" transparent statusBarTranslucent onRequestClose={close}>
      <View style={[styles.backdrop, { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing.md }]}>
        <View style={styles.topBar}>
          <Pressable onPress={close} hitSlop={10}>
            <MaterialCommunityIcons name="close" size={26} color="#FFFFFF" />
          </Pressable>
          <Text style={styles.title}>Draw</Text>
          <View style={styles.topActions}>
            <Pressable onPress={() => setStrokes((l) => l.slice(0, -1))} hitSlop={10} accessibilityLabel="Undo">
              <MaterialCommunityIcons name="undo" size={24} color="#FFFFFF" />
            </Pressable>
            <Pressable onPress={() => setStrokes([])} hitSlop={10} accessibilityLabel="Clear">
              <MaterialCommunityIcons name="delete-outline" size={24} color="#FFFFFF" />
            </Pressable>
          </View>
        </View>

        <Animated.View
          entering={FadeIn.duration(250)}
          style={styles.canvas}
          onLayout={onLayout}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderGrant={(e) => start(e.nativeEvent.locationX, e.nativeEvent.locationY)}
          onResponderMove={(e) => move(e.nativeEvent.locationX, e.nativeEvent.locationY)}
          onResponderRelease={end}
          onResponderTerminate={end}
        >
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <DrawingView strokes={shown} size={canvasSize} />
          </View>
          {shown.length === 0 ? (
            <Text pointerEvents="none" style={styles.hint}>
              Draw with your finger
            </Text>
          ) : null}
        </Animated.View>

        <Animated.View entering={SlideInDown.duration(260).easing(Easing.out(Easing.cubic))} style={styles.tools}>
          <View style={styles.row}>
            {PALETTE.map((c) => (
              <Pressable
                key={c}
                onPress={() => setColor(c)}
                style={[styles.swatch, { backgroundColor: c }, c === color && styles.swatchOn]}
              />
            ))}
          </View>
          <View style={styles.row}>
            {WIDTHS.map((w) => (
              <Pressable key={w} onPress={() => setWidth(w)} style={[styles.brush, w === width && styles.brushOn]}>
                <View style={{ width: w / 2.2 + 4, height: w / 2.2 + 4, borderRadius: 40, backgroundColor: color }} />
              </Pressable>
            ))}
            <View style={styles.flex1} />
            <PressableScale
              onPress={send}
              disabled={strokes.length === 0 || tooBig}
              style={[styles.send, (strokes.length === 0 || tooBig) && styles.sendOff]}
            >
              <Text style={styles.sendText}>{tooBig ? "Too detailed" : "Send"}</Text>
              <MaterialCommunityIcons name="send" size={18} color={colors.onAccent} />
            </PressableScale>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(6,6,10,0.97)",
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
    justifyContent: "center",
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: {
    color: "#FFFFFF",
    fontSize: fontSize.lg,
    fontWeight: "900",
  },
  topActions: {
    flexDirection: "row",
    gap: spacing.lg,
  },
  canvas: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: radius.lg,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  hint: {
    color: "rgba(255,255,255,0.4)",
    fontSize: fontSize.md,
  },
  tools: {
    gap: spacing.md,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  swatch: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.25)",
  },
  swatchOn: {
    borderColor: "#FFFFFF",
    borderWidth: 3,
    transform: [{ scale: 1.15 }],
  },
  brush: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.2)",
  },
  brushOn: {
    borderColor: "#FFFFFF",
  },
  flex1: {
    flex: 1,
  },
  send: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  sendOff: {
    opacity: 0.4,
  },
  sendText: {
    color: colors.onAccent,
    fontWeight: "900",
    fontSize: fontSize.md,
  },
});
