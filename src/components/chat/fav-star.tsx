import { useEffect, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from "react-native-svg";

import { colors, theme } from "@/constants/theme";

// A 5-point star in a 24 x 24 box.
const STAR = "M12 1.8l2.9 6.4 7 .7-5.2 4.7 1.5 6.9L12 17l-6.2 3.5 1.5-6.9L2.1 8.9l7-.7z";
// A tiny 4-point sparkle (top right corner).
const SPARK = "M20 0.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z";

// The 8-Bit star: lit squares on a 9 x 9 grid.
const PIXELS = ["....#....", "...###...", "#########", ".#######.", "..#####..", "..##.##..", ".##...##.", "##.....##", "........."];

// Marks a favourite chat (next to the name in the list and in the chat).
// Its look follows the app icon you picked (☰ -> App icon): chrome, acid,
// sticker, aura, swiss, pixel-sort, 8-bit or the classic lime. It twinkles
// once when it appears.
export function FavStar({ size = 16 }: { size?: number }) {
  const pop = useSharedValue(0);
  useEffect(() => {
    pop.set(withSequence(withTiming(1, { duration: 260 }), withDelay(1200, withRepeat(withTiming(0.85, { duration: 900 }), 2, true))));
  }, [pop]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: 0.6 + 0.4 * pop.get() }, { rotate: `${(1 - pop.get()) * -40}deg` }] }));

  return (
    <Animated.View style={style} accessibilityLabel="Favourite">
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <StarArt />
      </Svg>
    </Animated.View>
  );
}

function StarArt() {
  switch (theme.id) {
    case "chrome":
    case "chrome-grid": // liquid chrome + a sparkle
      return (
        <>
          <Defs>
            <LinearGradient id="fs-chrome" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#FFFFFF" />
              <Stop offset="0.45" stopColor="#9AA3AD" />
              <Stop offset="0.55" stopColor="#4B525A" />
              <Stop offset="1" stopColor="#E6EBF0" />
            </LinearGradient>
          </Defs>
          <Path d={STAR} fill="url(#fs-chrome)" stroke="#FFFFFF" strokeWidth={0.8} />
          <Path d={SPARK} fill={colors.accent} />
        </>
      );
    case "aura":
    case "aura-pitch": // soft aura gradient with a glow
      return (
        <>
          <Defs>
            <LinearGradient id="fs-aura" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#FFB8E0" />
              <Stop offset="0.5" stopColor="#B69CFF" />
              <Stop offset="1" stopColor="#7FE0FF" />
            </LinearGradient>
          </Defs>
          <Path d={STAR} fill="#B69CFF" opacity={0.35} transform="translate(12 12) scale(1.25) translate(-12 -11)" />
          <Path d={STAR} fill="url(#fs-aura)" />
        </>
      );
    case "acid": // neon on black outline, with a sparkle
      return (
        <>
          <Path d={STAR} fill={colors.accent} stroke="#000000" strokeWidth={1.6} strokeLinejoin="round" />
          <Path d={SPARK} fill="#FF3DF5" />
        </>
      );
    case "sticker": // neo-brutalist: offset black shadow, thick outline
      return (
        <>
          <Path d={STAR} fill="#111111" transform="translate(1.6 1.6)" />
          <Path d={STAR} fill="#FFE14D" stroke="#111111" strokeWidth={1.6} strokeLinejoin="round" />
        </>
      );
    case "swiss": // flat, sharp, red
      return <Path d={STAR} fill="#E3000F" />;
    case "sort": // pixel-sort stripes inside the star
      return (
        <>
          <Defs>
            <LinearGradient id="fs-sort" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor="#FF4D8D" />
              <Stop offset="0.33" stopColor="#FF4D8D" />
              <Stop offset="0.33" stopColor="#FFB800" />
              <Stop offset="0.66" stopColor="#FFB800" />
              <Stop offset="0.66" stopColor="#3DE0FF" />
              <Stop offset="1" stopColor="#3DE0FF" />
            </LinearGradient>
          </Defs>
          <Path d={STAR} fill="url(#fs-sort)" />
        </>
      );
    case "8bit": // made of squares
      return (
        <G>
          {PIXELS.flatMap((row, y) =>
            [...row].map((c, x) =>
              c === "#" ? <Rect key={`${x}-${y}`} x={1.5 + x * 2.33} y={1.5 + y * 2.33} width={2.4} height={2.4} fill="#FFD400" /> : null
            )
          )}
        </G>
      );
    default: // classic: the lime accent with a sparkle
      return (
        <>
          <Path d={STAR} fill={colors.accent} />
          <Path d={SPARK} fill={colors.text} />
        </>
      );
  }
}

// The theme's two "signature" colours (for the ring, foil and sparks).
const THEME_PAIR: Record<string, [string, string]> = {
  chrome: ["#FFFFFF", "#7A8591"],
  "chrome-grid": ["#FFFFFF", "#7A8591"],
  acid: ["#C6FF00", "#FF3DF5"],
  sticker: ["#FFE14D", "#111111"],
  aura: ["#FFB8E0", "#7FE0FF"],
  "aura-pitch": ["#FFB8E0", "#7FE0FF"],
  swiss: ["#E3000F", "#111111"],
  sort: ["#FF4D8D", "#3DE0FF"],
  "8bit": ["#FFD400", "#3D7BFF"],
};
const pair = (): [string, string] => THEME_PAIR[theme.id] ?? [colors.accent, "#3DE0FF"];

// Around a favourite's photo in the list: a two-colour ring (the theme's
// colours), dashed, that keeps spinning.
export function FavAvatarRing({ size, children }: { size: number; children: ReactNode }) {
  const [a, b] = pair();
  const spin = useSharedValue(0);
  useEffect(() => {
    spin.set(withRepeat(withTiming(1, { duration: 4000 }), -1, false));
  }, [spin]);
  const ring = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.get() * 360}deg` }] }));
  const box = size + 10;
  const r = box / 2 - 2;
  return (
    <View style={{ width: box, height: box, alignItems: "center", justifyContent: "center" }}>
      <Animated.View style={[StyleSheet.absoluteFill, ring]}>
        <Svg width={box} height={box}>
          <Defs>
            <LinearGradient id="fav-ring" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={a} />
              <Stop offset="0.5" stopColor={b} />
              <Stop offset="1" stopColor={a} />
            </LinearGradient>
          </Defs>
          <Circle cx={box / 2} cy={box / 2} r={r} stroke="url(#fav-ring)" strokeWidth={3} strokeDasharray="14 6" fill="none" />
        </Svg>
      </Animated.View>
      {children}
    </View>
  );
}
