import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";

import { colors, radius } from "@/constants/theme";
import { buzzSuccess } from "@/lib/haptics";

const DOTS = 12;
const BURST_DISTANCE = 90;
const SIZE = 120;

// A lime tick that grows in smoothly while 12 dots shoot outwards and fade, like a
// small firework. One shared "progress" value drives every dot.
export function SuccessBurst() {
  const progress = useSharedValue(0);
  const tickScale = useSharedValue(0);

  useEffect(() => {
    buzzSuccess(); // phones: a "done!" buzz with the tick
    tickScale.set(withTiming(1, { duration: 320, easing: Easing.out(Easing.cubic) }));
    progress.set(withDelay(80, withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) })));
  }, [progress, tickScale]);

  const tickStyle = useAnimatedStyle(() => ({ transform: [{ scale: tickScale.get() }] }));

  return (
    <View style={styles.box}>
      {Array.from({ length: DOTS }, (_, i) => (
        <Dot key={i} angle={(i / DOTS) * Math.PI * 2} progress={progress} big={i % 2 === 0} />
      ))}
      <Animated.View style={[styles.tick, tickStyle]}>
        <MaterialCommunityIcons name="check-bold" size={64} color={colors.onAccent} />
      </Animated.View>
    </View>
  );
}

function Dot({ angle, progress, big }: { angle: number; progress: SharedValue<number>; big: boolean }) {
  const style = useAnimatedStyle(() => {
    const p = progress.get();
    const distance = BURST_DISTANCE * p;
    return {
      opacity: 1 - p,
      transform: [
        { translateX: Math.cos(angle) * distance },
        { translateY: Math.sin(angle) * distance },
        { scale: 1 - p * 0.5 },
      ],
    };
  });
  return <Animated.View style={[styles.dot, big ? styles.dotBig : null, style]} />;
}

const styles = StyleSheet.create({
  box: {
    width: SIZE * 2,
    height: SIZE * 2,
    alignItems: "center",
    justifyContent: "center",
  },
  tick: {
    width: SIZE,
    height: SIZE,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  dot: {
    position: "absolute",
    width: 8,
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
  },
  dotBig: {
    width: 12,
    height: 12,
  },
});
