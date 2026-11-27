import type { ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import Animated, { Easing, FadeInDown } from "react-native-reanimated";

type Props = {
  index?: number; // position in a list; each one starts a little later (a "stagger")
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

const STEP_MS = 50; // delay between one item and the next
const MAX_DELAY_MS = 400; // long lists shouldn't keep the user waiting

// Fades its content in while gliding it up a few pixels. Plain ease-out,
// no bounce.
export function Appear({ index = 0, children, style }: Props) {
  const delay = Math.min(index * STEP_MS, MAX_DELAY_MS);
  return (
    <Animated.View
      entering={FadeInDown.delay(delay).duration(320).easing(Easing.out(Easing.cubic))}
      style={style}
    >
      {children}
    </Animated.View>
  );
}
