import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";

import { colors, radius } from "@/constants/theme";

// The ticket slides down out of a lime "printer slot", like a cinema ticket
// coming out of a machine. The box clips it, so it appears from the slot.
export function PrintReveal({ children, delayMs = 300 }: { children: ReactNode; delayMs?: number }) {
  const [height, setHeight] = useState(0);
  const progress = useSharedValue(0); // 0 = hidden inside the slot, 1 = fully printed

  const ticketStyle = useAnimatedStyle(() => ({
    opacity: height === 0 ? 0 : 1,
    transform: [{ translateY: -(1 - progress.get()) * height }],
  }));

  return (
    <View>
      <View style={styles.slot} />
      <View style={styles.clip}>
        <Animated.View
          style={ticketStyle}
          onLayout={(e) => {
            if (height > 0) return; // measure once, then print
            setHeight(e.nativeEvent.layout.height);
            progress.set(
              withDelay(delayMs, withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) }))
            );
          }}
        >
          {children}
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  slot: {
    height: 6,
    marginHorizontal: -6, // a little wider than the ticket, like a real slot
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
  },
  clip: {
    overflow: "hidden",
  },
});
