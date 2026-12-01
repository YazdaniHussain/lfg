import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRef, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import Swipeable, { type SwipeableMethods } from "react-native-gesture-handler/ReanimatedSwipeable";
import Animated, { interpolate, useAnimatedStyle, type SharedValue } from "react-native-reanimated";

import { colors } from "@/constants/theme";
import { tapLight } from "@/lib/haptics";

// Swipe a message to the right to reply (like WhatsApp): a reply arrow
// grows in behind it, and letting go past the line starts the reply.
export function SwipeToReply({ enabled, onReply, children }: { enabled: boolean; onReply: () => void; children: ReactNode }) {
  const ref = useRef<SwipeableMethods>(null);
  return (
    <Swipeable
      ref={ref}
      enabled={enabled}
      friction={2}
      leftThreshold={56}
      overshootLeft={false}
      renderLeftActions={(progress) => <ReplyArrow progress={progress} />}
      onSwipeableOpen={() => {
        tapLight();
        onReply();
        ref.current?.close(); // spring back into place
      }}
    >
      {children}
    </Swipeable>
  );
}

function ReplyArrow({ progress }: { progress: SharedValue<number> }) {
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(progress.get(), [0, 0.6, 1], [0, 0.6, 1]),
    transform: [{ scale: interpolate(progress.get(), [0, 1], [0.5, 1.1]) }],
  }));
  return (
    <View style={styles.slot}>
      <Animated.View style={[styles.circle, style]}>
        <MaterialCommunityIcons name="reply" size={20} color={colors.onAccent} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  slot: {
    width: 56,
    alignItems: "center",
    justifyContent: "center",
  },
  circle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
});
