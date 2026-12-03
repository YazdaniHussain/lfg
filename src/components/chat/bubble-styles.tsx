import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";

import { colors } from "@/constants/theme";
import type { BubbleStyle } from "@/lib/chat";

// Extra room above a bubble for what grows out of it (tulips, flames, candles).
export const BUBBLE_ROOM: Record<BubbleStyle, number> = { glow: 6, hearts: 4, tulips: 28, fire: 20, cake: 30 };

// The cake bubble's own look: sponge with a strawberry plate line, dark text.
export const CAKE_LOOK = {
  bubble: { backgroundColor: "#F7DDB0", borderColor: "#E58FB0", borderWidth: 0, borderBottomWidth: 5 },
  text: { color: "#4A2A0A" },
};

// A value that goes 0 -> 1 again and again (smooth).
function useLoop(ms: number, delay = 0, reverse = false) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withDelay(delay, withRepeat(withTiming(1, { duration: ms, easing: Easing.inOut(Easing.sin) }), -1, reverse)));
  }, [t, ms, delay, reverse]);
  return t;
}

// Drawn on a text bubble that was sent with a bubble style. Sits around /
// above the bubble (touches go through). Smooth loops only, no bounce.
export function BubbleStyleLayer({ style, mine }: { style: BubbleStyle; mine: boolean }) {
  switch (style) {
    case "glow":
      return <Glow mine={mine} />;
    case "hearts":
      return <Hearts />;
    case "tulips":
      return <Tulips />;
    case "fire":
      return <Flames />;
    case "cake":
      return <Candles />;
  }
}

// A soft neon halo that breathes.
function Glow({ mine }: { mine: boolean }) {
  const t = useLoop(1600, 0, true);
  const c = mine ? colors.accent : "#B69CFF";
  const halo = useAnimatedStyle(() => ({ opacity: 0.35 + t.get() * 0.45 }));
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, halo]}>
      <View style={[s.halo, { borderColor: c, top: -6, left: -6, right: -6, bottom: -6, opacity: 0.25 }]} />
      <View style={[s.halo, { borderColor: c, top: -3, left: -3, right: -3, bottom: -3, opacity: 0.55 }]} />
    </Animated.View>
  );
}

// Little hearts floating up out of the top corner, one after another.
function Hearts() {
  return (
    <View pointerEvents="none" style={s.top}>
      {[0, 700, 1400].map((d, i) => (
        <FloatHeart key={i} delay={d} x={70 + i * 9} color={["#FF4D8D", "#FF8FB8", "#FF2D6F"][i]} />
      ))}
    </View>
  );
}
function FloatHeart({ delay, x, color }: { delay: number; x: number; color: string }) {
  const t = useLoop(2100, delay);
  const st = useAnimatedStyle(() => ({
    opacity: Math.sin(t.get() * Math.PI),
    transform: [{ translateY: -t.get() * 34 }, { translateX: Math.sin(t.get() * 6) * 5 }, { scale: 0.6 + t.get() * 0.5 }],
  }));
  return (
    <Animated.View style={[s.heart, { left: `${x}%` }, st]}>
      <Svg width={14} height={14} viewBox="0 0 24 24">
        <Path
          d="M12 21s-7.5-4.6-10-9.2C.4 8.4 2.4 4.5 6 4.5c2.2 0 3.6 1.3 4.5 2.6.3.4.9.4 1.2 0 .9-1.3 2.3-2.6 4.5-2.6 3.6 0 5.6 3.9 4 7.3C19.5 16.4 12 21 12 21z"
          fill={color}
        />
      </Svg>
    </Animated.View>
  );
}

// Tulips grow out of the top edge once, then sway gently.
const TULIPS = [
  { x: 14, color: "#FF5C8A", h: 26 },
  { x: 30, color: "#FFC233", h: 20 },
  { x: 46, color: "#C77DFF", h: 24 },
];
function Tulips() {
  return (
    <View pointerEvents="none" style={s.top}>
      {TULIPS.map((tl, i) => (
        <Tulip key={i} {...tl} delay={i * 180} />
      ))}
    </View>
  );
}
function Tulip({ x, color, h, delay }: { x: number; color: string; h: number; delay: number }) {
  const grow = useSharedValue(0);
  const sway = useLoop(2400, delay, true);
  useEffect(() => {
    grow.set(withDelay(delay, withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) })));
  }, [grow, delay]);
  const st = useAnimatedStyle(() => ({
    opacity: grow.get(),
    transform: [{ translateY: (1 - grow.get()) * h }, { rotate: `${(sway.get() - 0.5) * 8}deg` }],
  }));
  return (
    <Animated.View style={[s.tulip, { left: x, top: -h }, st]}>
      <Svg width={16} height={h} viewBox={`0 0 16 ${h}`}>
        <Path d={`M8 ${h} L8 10`} stroke="#3FA34D" strokeWidth={2} />
        <Path d={`M8 ${h - 6} q-6 -2 -6 -8 q5 1 6 6`} fill="#4CBF5A" />
        <Path d="M2 3 L5 6 L8 1 L11 6 L14 3 L14 8 Q8 14 2 8 Z" fill={color} />
      </Svg>
    </Animated.View>
  );
}

// Small flames dancing along the top edge.
function Flames() {
  return (
    <View pointerEvents="none" style={s.top}>
      {[10, 26, 42, 58, 74].map((x, i) => (
        <Flame key={i} x={`${x}%`} delay={i * 130} size={12 + (i % 2) * 5} />
      ))}
    </View>
  );
}
function Flame({ x, delay, size }: { x: string; delay: number; size: number }) {
  const t = useLoop(420, delay, true);
  const st = useAnimatedStyle(() => ({ transform: [{ scaleY: 0.8 + t.get() * 0.35 }, { scaleX: 1 - t.get() * 0.12 }] }));
  return (
    <Animated.View style={[s.flame, { left: x as `${number}%`, top: -size, width: size * 0.7, height: size }, st]}>
      <FlameShape w={size * 0.7} h={size} />
    </Animated.View>
  );
}
function FlameShape({ w, h }: { w: number; h: number }) {
  return (
    <Svg width={w} height={h} viewBox="0 0 10 14">
      <Defs>
        <LinearGradient id="bs-flame" x1="0" y1="1" x2="0" y2="0">
          <Stop offset="0" stopColor="#FF3B1F" />
          <Stop offset="0.6" stopColor="#FF9F1C" />
          <Stop offset="1" stopColor="#FFE14D" />
        </LinearGradient>
      </Defs>
      <Path d="M5 0 C7 4 10 6 10 9.5 A5 4.5 0 0 1 0 9.5 C0 7 2 6 3 4 C3.5 6 4.5 6 5 0 Z" fill="url(#bs-flame)" />
    </Svg>
  );
}

// The cake: pink frosting dripping over the top edge and three candles.
function Candles() {
  return (
    <View pointerEvents="none" style={s.top}>
      <Svg style={s.frosting} width="100%" height={12} viewBox="0 0 100 12" preserveAspectRatio="none">
        <Path
          d="M0 0 H100 V5 Q95 12 90 5 Q85 10 80 5 Q74 12 68 5 Q62 9 56 5 Q50 12 44 5 Q38 10 32 5 Q26 12 20 5 Q14 9 8 5 Q4 11 0 5 Z"
          fill="#FF9EC0"
        />
      </Svg>
      {[30, 50, 70].map((x, i) => (
        <View key={i} style={[s.candle, { left: `${x}%` }]}>
          <CandleFlame delay={i * 150} />
          <Svg width={6} height={16}>
            <Rect width={6} height={16} rx={1.5} fill={["#7FD3FF", "#FFE14D", "#B69CFF"][i]} />
            <Rect y={4} width={6} height={2} fill="#FFFFFF" opacity={0.7} />
            <Rect y={10} width={6} height={2} fill="#FFFFFF" opacity={0.7} />
          </Svg>
        </View>
      ))}
    </View>
  );
}
function CandleFlame({ delay }: { delay: number }) {
  const t = useLoop(380, delay, true);
  const st = useAnimatedStyle(() => ({ transform: [{ scaleY: 0.85 + t.get() * 0.3 }, { rotate: `${(t.get() - 0.5) * 10}deg` }] }));
  return (
    <Animated.View style={st}>
      <FlameShape w={7} h={10} />
    </Animated.View>
  );
}

const s = StyleSheet.create({
  halo: {
    position: "absolute",
    borderWidth: 2,
    borderRadius: 22,
  },
  top: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    height: 0,
  },
  heart: {
    position: "absolute",
    top: -6,
  },
  tulip: {
    position: "absolute",
  },
  flame: {
    position: "absolute",
  },
  frosting: {
    position: "absolute",
    top: 0,
    left: 0,
  },
  candle: {
    position: "absolute",
    top: -26,
    alignItems: "center",
    marginLeft: -3,
  },
});
