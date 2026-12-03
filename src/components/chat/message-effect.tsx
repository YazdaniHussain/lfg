import { useEffect } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming, type SharedValue } from "react-native-reanimated";

import { colors } from "@/constants/theme";
import type { MessageEffect } from "@/lib/chat";
import { seededRandom } from "@/lib/sticker-art";

const COUNT = 28; // pieces on screen
const LENGTH = 2600; // ms for the whole effect
const CONFETTI = ["#FF3B6B", "#FFD400", "#3DE0FF", "#7CFF4D", "#B69CFF", "#FF8A00"];
const BALLS = ["⚽", "🏀", "🏏", "🎾", "🏸", "🏐", "🏑"];

type Piece = { x: number; y: number; delay: number; size: number; spin: number; drift: number; glyph: string; color: string };

// Plays a message effect over the whole chat once, then calls onDone.
// Each piece has its own start time, size and drift (seeded by the message
// id, so it's the same on both phones). Taps go through to the chat.
export function MessageEffectOverlay({ effect, seed, onDone }: { effect: MessageEffect; seed: string; onDone: () => void }) {
  const { width, height } = useWindowDimensions();
  const rand = seededRandom(`${seed}-${effect}`);
  const pieces: Piece[] = Array.from({ length: COUNT }, (_, i) => ({
    x: rand() * width,
    y: rand() * height * 0.85, // sparkles: where it twinkles
    delay: rand() * 900,
    size: 18 + rand() * 22,
    spin: (rand() - 0.5) * 720,
    drift: (rand() - 0.5) * 80,
    glyph: effect === "love" ? (i % 3 ? "💖" : "💗") : effect === "fire" ? "🔥" : effect === "sparkles" ? "✨" : BALLS[i % BALLS.length],
    color: CONFETTI[i % CONFETTI.length],
  }));

  useEffect(() => {
    const t = setTimeout(onDone, LENGTH + 300);
    return () => clearTimeout(t);
  }, [onDone]);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {pieces.map((p, i) => (
        <PieceView key={i} piece={p} effect={effect} height={height} />
      ))}
    </View>
  );
}

function PieceView({ piece, effect, height }: { piece: Piece; effect: MessageEffect; height: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withDelay(piece.delay, withTiming(1, { duration: LENGTH - piece.delay, easing: Easing.out(Easing.quad) })));
  }, [t, piece.delay]);
  const style = useAnimatedStyle(() => moveFor(effect, t, piece, height));

  return (
    <Animated.View style={[styles.piece, { left: piece.x }, style]}>
      {effect === "confetti" ? (
        <View style={[styles.confetti, { backgroundColor: piece.color, width: piece.size * 0.4, height: piece.size * 0.7 }]} />
      ) : (
        <Text style={{ fontSize: piece.size }}>{piece.glyph}</Text>
      )}
    </Animated.View>
  );
}

// How each effect moves: confetti + balls fall (balls bounce), love + fire
// rise, sparkles twinkle in place.
function moveFor(effect: MessageEffect, t: SharedValue<number>, p: Piece, height: number) {
  "worklet";
  const v = t.get();
  const fade = v < 0.85 ? 1 : (1 - v) / 0.15;
  if (effect === "love" || effect === "fire") {
    return {
      opacity: v === 0 ? 0 : fade,
      transform: [{ translateY: height - v * (height + 80) }, { translateX: Math.sin(v * 6 + p.drift) * 18 }, { scale: 0.6 + v * 0.6 }],
    };
  }
  if (effect === "sparkles") {
    const tw = Math.sin(v * Math.PI);
    return { opacity: tw, transform: [{ translateY: p.y }, { scale: 0.3 + tw }, { rotate: `${v * 90}deg` }] };
  }
  // confetti + balls: fall from above; balls bounce once near the bottom
  const fall = effect === "balls" ? Math.min(1, v * 1.4) : v;
  const bounce = effect === "balls" && v > 0.7 ? Math.sin(((v - 0.7) / 0.3) * Math.PI) * 60 : 0;
  return {
    opacity: v === 0 ? 0 : fade,
    transform: [
      { translateY: -60 + fall * (height + 20) * (effect === "balls" ? 0.85 : 1) - bounce },
      { translateX: p.drift * v },
      { rotate: `${p.spin * v}deg` },
    ],
  };
}

const styles = StyleSheet.create({
  piece: {
    position: "absolute",
    top: 0,
  },
  confetti: {
    borderRadius: 2,
    borderColor: colors.background,
  },
});
