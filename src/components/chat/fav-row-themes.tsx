import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from "react-native-reanimated";
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, RadialGradient, Rect, Stop } from "react-native-svg";

import { colors, radius, theme } from "@/constants/theme";

// Behind a favourite chat's row in the list: a design of its own for every
// app icon. The left and middle (photo + name + message) stay calm and in the
// theme's own light / dark, so the text is always easy to read; the art lives
// at the right edge and in slow, smooth loops (no bounce).
export function FavRowBackdrop() {
  return (
    <View style={[StyleSheet.absoluteFill, s.wrap]} pointerEvents="none">
      <Design />
    </View>
  );
}

function Design() {
  switch (theme.id) {
    case "chrome":
    case "chrome-grid":
      return <ChromeRow />;
    case "acid":
      return <AcidRow />;
    case "sticker":
      return <StickerRow />;
    case "aura":
    case "aura-pitch":
      return <AuraRow light={theme.id === "aura-pitch"} />;
    case "swiss":
      return <SwissRow />;
    case "sort":
      return <SortRow />;
    case "8bit":
      return <PixelRow />;
    default:
      return <ClassicRow />;
  }
}

// A value that runs 0 -> 1 again and again (smooth, linear).
function useLoop(ms: number, delay = 0) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withDelay(delay, withRepeat(withTiming(1, { duration: ms, easing: Easing.linear }), -1, false)));
  }, [t, ms, delay]);
  return t;
}

// Classic (lime): a lime glow from the bottom-right, a thin light sweeping
// across now and then, and sparks rising.
function ClassicRow() {
  const t = useLoop(3800);
  const sheen = useAnimatedStyle(() => ({ transform: [{ translateX: -200 + t.get() * 700 }, { rotate: "22deg" }] }));
  return (
    <>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <RadialGradient id="fr-lime" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={colors.accent} stopOpacity={0.35} />
            <Stop offset="1" stopColor={colors.accent} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx="88%" cy="110%" r={70} fill="url(#fr-lime)" />
      </Svg>
      <Animated.View style={[s.thinBand, sheen]} />
      <Sparks colors={[colors.accent, "#3DE0FF"]} />
    </>
  );
}

// Chrome: liquid-metal blobs on the right, a silver edge and a slow sheen.
function ChromeRow() {
  const t = useLoop(4200);
  const sheen = useAnimatedStyle(() => ({ transform: [{ translateX: -200 + t.get() * 700 }, { rotate: "22deg" }] }));
  return (
    <>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <RadialGradient id="fr-chrome" cx="50%" cy="40%" r="55%">
            <Stop offset="0" stopColor="#FFFFFF" />
            <Stop offset="0.45" stopColor="#A9B2BC" />
            <Stop offset="0.75" stopColor="#3B4148" />
            <Stop offset="1" stopColor="#D9DEE3" />
          </RadialGradient>
        </Defs>
        <Circle cx="80%" cy="118%" r={24} fill="url(#fr-chrome)" opacity={0.5} />
        <Circle cx="68%" cy="112%" r={13} fill="url(#fr-chrome)" opacity={0.4} />
        <Rect x={0} y={0} width="100%" height={1.5} fill="#FFFFFF" opacity={0.55} />
      </Svg>
      <Animated.View style={[s.thinBand, sheen]} />
      <Sparks colors={["#FFFFFF", "#C9D1D9"]} />
    </>
  );
}

// Acid: a neon grid fading in from the right, a magenta glow and a scanline.
function AcidRow() {
  const t = useLoop(2600);
  const scan = useAnimatedStyle(() => ({ transform: [{ translateY: -10 + t.get() * 100 }] }));
  return (
    <>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <LinearGradient id="fr-acid-fade" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0.45" stopColor="#C6FF00" stopOpacity={0} />
            <Stop offset="1" stopColor="#C6FF00" stopOpacity={0.5} />
          </LinearGradient>
          <RadialGradient id="fr-acid-glow" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#FF3DF5" stopOpacity={0.55} />
            <Stop offset="1" stopColor="#FF3DF5" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <G stroke="url(#fr-acid-fade)" strokeWidth={1}>
          {Array.from({ length: 14 }, (_, i) => (
            <Line key={`v${i}`} x1={`${50 + i * 4}%`} y1="0" x2={`${50 + i * 4}%`} y2="100%" />
          ))}
          {Array.from({ length: 6 }, (_, i) => (
            <Line key={`h${i}`} x1="45%" y1={`${i * 20}%`} x2="100%" y2={`${i * 20}%`} />
          ))}
        </G>
        <Circle cx="92%" cy="80%" r={46} fill="url(#fr-acid-glow)" />
      </Svg>
      <Animated.View style={[s.scan, scan]} />
    </>
  );
}

// Sticker (light): pale-yellow card, halftone dots and two starburst stickers.
function StickerRow() {
  const t = useLoop(6000);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${t.get() * 360}deg` }] }));
  return (
    <>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: "#FFF4B8" }]} />
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <G fill="#111111" opacity={0.16}>
          {Array.from({ length: 30 }, (_, i) => (
            <Circle key={i} cx={`${70 + (i % 6) * 5}%`} cy={`${12 + Math.floor(i / 6) * 18}%`} r={1.6 + (i % 6) * 0.45} />
          ))}
        </G>
      </Svg>
      <Animated.View style={[s.burst, spin]}>
        <Svg width={26} height={26} viewBox="0 0 24 24">
          <Path
            d="M12 0l2.4 5.6L20.5 3.5 18.4 9.6 24 12l-5.6 2.4 2.1 6.1-6.1-2.1L12 24l-2.4-5.6-6.1 2.1 2.1-6.1L0 12l5.6-2.4-2.1-6.1 6.1 2.1z"
            fill="#FF5FD2"
            stroke="#111111"
            strokeWidth={1.2}
          />
        </Svg>
      </Animated.View>
    </>
  );
}

// Aura: soft colour clouds drifting slowly on the right (pastel on light).
function AuraRow({ light }: { light: boolean }) {
  const t = useLoop(7000);
  const drift = useAnimatedStyle(() => ({
    transform: [{ translateX: Math.sin(t.get() * Math.PI * 2) * 18 }, { translateY: Math.cos(t.get() * Math.PI * 2) * 8 }],
  }));
  const op = light ? 0.55 : 0.6;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, drift]}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <RadialGradient id="fr-aura-a" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#FF8FD0" stopOpacity={op} />
            <Stop offset="1" stopColor="#FF8FD0" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="fr-aura-b" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#7FB8FF" stopOpacity={op} />
            <Stop offset="1" stopColor="#7FB8FF" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="fr-aura-c" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#B69CFF" stopOpacity={op} />
            <Stop offset="1" stopColor="#B69CFF" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx="80%" cy="30%" r={60} fill="url(#fr-aura-a)" />
        <Circle cx="95%" cy="85%" r={55} fill="url(#fr-aura-b)" />
        <Circle cx="66%" cy="100%" r={44} fill="url(#fr-aura-c)" />
      </Svg>
    </Animated.View>
  );
}

// Swiss (light): white card, a bold red block on the right edge, a fine grid.
function SwissRow() {
  const t = useLoop(3000);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: -Math.abs(Math.sin(t.get() * Math.PI)) * 40 }] }));
  return (
    <>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: "#FFFFFF" }]} />
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <G stroke="#111111" strokeWidth={0.6} opacity={0.12}>
          {Array.from({ length: 9 }, (_, i) => (
            <Line key={i} x1={`${60 + i * 5}%`} y1="0" x2={`${60 + i * 5}%`} y2="100%" />
          ))}
        </G>
        <Rect x="98.5%" y="0" width="1.5%" height="100%" fill="#E3000F" />
      </Svg>
      <Animated.View style={[s.swissDot, slide]} />
    </>
  );
}

// Sort: pixel-sorted colour streaks on the right, slowly sliding down.
const STREAKS = ["#FF4D8D", "#FFB800", "#3DE0FF", "#7CFF4D", "#FF4D8D", "#8E5CFF", "#FFB800", "#3DE0FF", "#FF4D8D", "#7CFF4D"];
function SortRow() {
  const t = useLoop(3200);
  const fall = useAnimatedStyle(() => ({ transform: [{ translateY: -90 + t.get() * 90 }] }));
  return (
    <>
      <Animated.View style={[s.streaks, fall]}>
        {STREAKS.map((c, i) => (
          <View key={i} style={{ flex: 1, backgroundColor: c, opacity: 0.1 + (i / STREAKS.length) * 0.3 }} />
        ))}
      </Animated.View>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <LinearGradient id="fr-sort-fade" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0.55" stopColor={colors.card} stopOpacity={1} />
            <Stop offset="0.8" stopColor={colors.card} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#fr-sort-fade)" />
      </Svg>
    </>
  );
}

// 8-Bit: pixel stars blinking, and a pixel border along the top and bottom.
const PIXEL_STARS = [
  { x: "74%", y: "74%", d: 0 },
  { x: "82%", y: "60%", d: 400 },
  { x: "90%", y: "78%", d: 800 },
] as const;
function PixelRow() {
  return (
    <>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <G fill="#FFD400">
          {Array.from({ length: 40 }, (_, i) => (
            <Rect key={`t${i}`} x={`${i * 2.5}%`} y={0} width={4} height={4} opacity={i % 2 ? 0.5 : 0.9} />
          ))}
        </G>
        <G fill="#3D7BFF">
          {Array.from({ length: 40 }, (_, i) => (
            <Rect key={`b${i}`} x={`${i * 2.5}%`} y="96%" width={4} height={4} opacity={i % 2 ? 0.9 : 0.5} />
          ))}
        </G>
      </Svg>
      {PIXEL_STARS.map((p, i) => (
        <PixelStar key={i} left={p.x} top={p.y} delay={p.d} />
      ))}
    </>
  );
}

function PixelStar({ left, top, delay }: { left: string; top: string; delay: number }) {
  const t = useLoop(1600, delay);
  const blink = useAnimatedStyle(() => ({ opacity: t.get() < 0.5 ? 1 : 0.15 })); // on / off, like a pixel
  return (
    <Animated.View style={[{ position: "absolute", left: left as `${number}%`, top: top as `${number}%` }, blink]}>
      <Svg width={12} height={12} viewBox="0 0 3 3">
        <Rect x={1} y={0} width={1} height={3} fill="#FFFFFF" />
        <Rect x={0} y={1} width={3} height={1} fill="#FFFFFF" />
      </Svg>
    </Animated.View>
  );
}

// Little four-point sparks rising and fading at the right side.
const SPARKS = [
  { left: "60%", delay: 0, size: 9 },
  { left: "71%", delay: 900, size: 7 },
  { left: "80%", delay: 1700, size: 11 },
  { left: "89%", delay: 500, size: 8 },
  { left: "95%", delay: 1300, size: 10 },
] as const;
function Sparks({ colors: pair }: { colors: [string, string] }) {
  return (
    <>
      {SPARKS.map((sp, i) => (
        <Spark key={i} left={sp.left} delay={sp.delay} size={sp.size} color={pair[i % 2]} />
      ))}
    </>
  );
}
function Spark({ left, delay, size, color }: { left: string; delay: number; size: number; color: string }) {
  const t = useLoop(2600, delay);
  const st = useAnimatedStyle(() => ({
    opacity: Math.sin(t.get() * Math.PI) * 0.9,
    transform: [{ translateY: 60 - t.get() * 70 }, { rotate: `${t.get() * 180}deg` }],
  }));
  return (
    <Animated.View style={[s.spark, { left: left as `${number}%` }, st]}>
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path d="M12 0l2.6 9.4L24 12l-9.4 2.6L12 24l-2.6-9.4L0 12l9.4-2.6z" fill={color} />
      </Svg>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  wrap: {
    overflow: "hidden",
    borderRadius: radius.lg,
  },
  band: {
    position: "absolute",
    top: -60,
    bottom: -60,
    width: 220,
  },
  thinBand: {
    position: "absolute",
    top: -60,
    bottom: -60,
    width: 26,
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  scan: {
    position: "absolute",
    left: "45%",
    right: 0,
    top: 0,
    height: 2,
    backgroundColor: "#C6FF00",
    opacity: 0.45,
  },
  burst: {
    position: "absolute",
    right: 40,
    bottom: -8,
    opacity: 0.85,
  },
  swissDot: {
    position: "absolute",
    right: "26%",
    bottom: 6,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#E3000F",
  },
  streaks: {
    position: "absolute",
    right: 0,
    top: 0,
    width: "26%",
    height: 220,
    flexDirection: "row",
  },
  spark: {
    position: "absolute",
    bottom: 4,
  },
});
