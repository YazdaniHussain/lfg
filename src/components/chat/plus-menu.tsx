import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, type ComponentProps } from "react";
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions } from "react-native";
import Animated, { Easing, FadeIn, useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";

import { colors } from "@/constants/theme";

type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];
export type PlusItem = { icon: IconName; label: string; onPress: () => void };

// Each item's own colour (its icon, a soft tint behind it and a thin edge).
const HUE: Record<string, string> = {
  Camera: "#FF5C7A",
  Photo: "#4D8DFF",
  Voice: "#2EE6A6",
  Video: "#B07CFF",
  File: "#9AA4B2",
  Location: "#3DD6FF",
  "My booking": "#C6FF00",
  GIF: "#FFC233",
  Sticker: "#7CFF4D",
  Draw: "#FF7A45",
  Gift: "#FF5FD2",
  Special: "#8F7CFF",
  Poll: "#FF9F1C",
  Huddle: "#5C8CFF",
  "Pitch Report": "#C6FF00",
};

// ---------------------------------------------------------------------
// The orbit menu: tapping "+" turns it into ✕, the chat dims, and the
// options glide out of the "+" along four curved orbits (inner = the ones
// you use most). Smooth, no bounce. Tap one, or anywhere else to close.
// ---------------------------------------------------------------------
const ORBITS = [
  ["Camera", "Photo", "Voice"],
  ["GIF", "Sticker", "Draw", "Gift"],
  ["Special", "Location", "Video", "File"],
  ["My booking", "Pitch Report", "Poll", "Huddle"],
];
const RADII = [92, 162, 232, 302]; // each orbit's distance from the "+"
const DOT = 50; // one option's circle

export function OrbitMenu({
  open,
  anchor,
  items,
  onClose,
}: {
  open: boolean;
  anchor: { x: number; y: number } | null; // the "+" button's centre on screen
  items: PlusItem[];
  onClose: () => void;
}) {
  const { width } = useWindowDimensions();
  if (!open || !anchor) return null;
  const byLabel = new Map(items.map((i) => [i.label, i]));
  // orbit sizes: as wide as the screen allows
  const room = width - anchor.x - DOT / 2 - 8;
  const k = Math.min(1, room / RADII[RADII.length - 1]); // smaller phones: a little tighter
  const radii = RADII.map((r) => r * k);

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close">
        <Animated.View entering={FadeIn.duration(180)} style={[StyleSheet.absoluteFill, orbit.dim]} />
        {/* the orbit lines */}
        <Animated.View entering={FadeIn.delay(80).duration(300)} style={StyleSheet.absoluteFill} pointerEvents="none">
          <Svg width="100%" height="100%">
            {radii.map((r) => (
              <Circle
                key={r}
                cx={anchor.x}
                cy={anchor.y}
                r={r}
                stroke="rgba(255,255,255,0.16)"
                strokeWidth={1.5}
                strokeDasharray="2 7"
                fill="none"
              />
            ))}
          </Svg>
        </Animated.View>
        {ORBITS.map((ring, ri) =>
          ring.map((label, i) => {
            const item = byLabel.get(label);
            if (!item) return null;
            // spread over a quarter circle: from almost straight up to almost flat right
            const deg = 88 - (ring.length === 1 ? 0 : (i * 72) / (ring.length - 1));
            const a = (deg * Math.PI) / 180;
            return (
              <OrbitDot
                key={label}
                item={item}
                from={anchor}
                to={{ x: anchor.x + radii[ri] * Math.cos(a), y: anchor.y - radii[ri] * Math.sin(a) }}
                delay={ri * 70 + i * 28}
                onDone={onClose}
              />
            );
          })
        )}
        {/* the "+" turned into ✕ */}
        <CloseKnob at={anchor} onPress={onClose} />
      </Pressable>
    </Modal>
  );
}

function OrbitDot({
  item,
  from,
  to,
  delay,
  onDone,
}: {
  item: PlusItem;
  from: { x: number; y: number };
  to: { x: number; y: number };
  delay: number;
  onDone: () => void;
}) {
  const t = useSharedValue(0);
  const press = useSharedValue(0);
  useEffect(() => {
    t.set(withDelay(delay, withTiming(1, { duration: 300, easing: Easing.out(Easing.cubic) })));
  }, [t, delay]);
  const st = useAnimatedStyle(() => ({
    opacity: t.get(),
    transform: [
      { translateX: from.x + (to.x - from.x) * t.get() - DOT / 2 },
      { translateY: from.y + (to.y - from.y) * t.get() - DOT / 2 },
      { scale: (0.4 + 0.6 * t.get()) * (1 - press.get() * 0.08) },
    ],
  }));
  const hue = HUE[item.label] ?? colors.accent;
  return (
    <Animated.View style={[orbit.dotBox, st]}>
      <Pressable
        onPress={() => {
          onDone();
          item.onPress();
        }}
        onPressIn={() => press.set(withTiming(1, { duration: 90 }))}
        onPressOut={() => press.set(withTiming(0, { duration: 140 }))}
        style={[orbit.dot, { backgroundColor: `${hue}33`, borderColor: hue }]}
        accessibilityLabel={item.label}
      >
        <MaterialCommunityIcons name={item.icon} size={24} color={hue} />
      </Pressable>
      <Text style={orbit.label} numberOfLines={1}>
        {item.label}
      </Text>
    </Animated.View>
  );
}

function CloseKnob({ at, onPress }: { at: { x: number; y: number }; onPress: () => void }) {
  const r = useSharedValue(0);
  useEffect(() => {
    r.set(withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) }));
  }, [r]);
  const st = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.get() * 135}deg` }] }));
  return (
    <Animated.View style={[orbit.knob, { left: at.x - 21, top: at.y - 21 }, st]}>
      <Pressable onPress={onPress} hitSlop={8} accessibilityLabel="Close the menu" style={orbit.knobInner}>
        <MaterialCommunityIcons name="plus" size={26} color={colors.onAccent} />
      </Pressable>
    </Animated.View>
  );
}

const orbit = StyleSheet.create({
  dim: {
    backgroundColor: "rgba(0,0,0,0.88)",
  },
  dotBox: {
    position: "absolute",
    left: 0,
    top: 0,
    width: DOT,
    alignItems: "center",
  },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    position: "absolute",
    top: DOT + 3,
    left: (DOT - 76) / 2,
    width: 76,
    textAlign: "center",
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "800",
  },
  knob: {
    position: "absolute",
    width: 42,
    height: 42,
  },
  knobInner: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
});
