import { MaterialCommunityIcons } from "@expo/vector-icons";
import {
  createContext,
  useContext,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";

import { colors } from "@/constants/theme";

type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];

// Where the small icon sits on screen (its centre and size), in window coordinates.
export type ZoomOrigin = { x: number; y: number; size: number; icon: IconName };

type ZoomContextValue = {
  // Grow the icon from `origin` to fill the screen, then call `navigate`.
  zoomFrom: (origin: ZoomOrigin, navigate: () => void) => void;
};

const ZoomContext = createContext<ZoomContextValue | null>(null);

const BIG_SIZE = 240; // final icon size; we draw it this big and shrink it, so it stays sharp
const ZOOM_MS = 380; // icon grows
const FADE_DELAY_MS = 120; // let the next screen start appearing first
const FADE_MS = 320; // overlay dissolves into the next screen

// Wrap the whole app once (in the root layout). It draws an invisible layer
// above every screen, used only while a zoom is running.
export function ZoomTransitionProvider({ children }: { children: ReactNode }) {
  const { width, height } = useWindowDimensions();
  const [icon, setIcon] = useState<IconName | null>(null);
  const busy = useRef(false); // ignore a second tap while one zoom is running

  const progress = useSharedValue(0); // 0 = icon at the card, 1 = big in the middle
  const fade = useSharedValue(1); // 1 = overlay visible, 0 = gone
  const start = useSharedValue({ dx: 0, dy: 0, scale: 0.1 });

  function zoomFrom(origin: ZoomOrigin, navigate: () => void) {
    if (busy.current) return;
    busy.current = true;

    // How far the icon is from the screen centre, and how small it starts.
    start.set({ dx: origin.x - width / 2, dy: origin.y - height / 2, scale: origin.size / BIG_SIZE });
    progress.set(0);
    fade.set(1);
    setIcon(origin.icon);
    progress.set(withTiming(1, { duration: ZOOM_MS, easing: Easing.out(Easing.cubic) }));

    setTimeout(() => {
      navigate(); // the next screen opens underneath the overlay...
      fade.set(withDelay(FADE_DELAY_MS, withTiming(0, { duration: FADE_MS }))); // ...then we reveal it
      setTimeout(() => {
        setIcon(null);
        busy.current = false;
      }, FADE_DELAY_MS + FADE_MS + 50);
    }, ZOOM_MS);
  }

  // Dark background fades in as the icon grows, and out with the final dissolve.
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: progress.get() * fade.get(),
  }));

  // Icon travels from the card to the centre while growing from small to big.
  const iconStyle = useAnimatedStyle(() => {
    const p = progress.get();
    const s = start.get();
    return {
      opacity: fade.get(),
      transform: [
        { translateX: s.dx * (1 - p) },
        { translateY: s.dy * (1 - p) },
        { scale: s.scale + (1 - s.scale) * p },
      ],
    };
  });

  return (
    <ZoomContext.Provider value={{ zoomFrom }}>
      <View style={styles.fill}>
        {children}
        {icon ? (
          // Blocks taps while it runs, so nothing else opens at the same time.
          <View style={StyleSheet.absoluteFill} pointerEvents="auto">
            <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]} />
            <Animated.View
              style={[
                styles.iconBox,
                { left: width / 2 - BIG_SIZE / 2, top: height / 2 - BIG_SIZE / 2 },
                iconStyle,
              ]}
            >
              <MaterialCommunityIcons name={icon} size={BIG_SIZE} color={colors.accent} />
            </Animated.View>
          </View>
        ) : null}
      </View>
    </ZoomContext.Provider>
  );
}

export function useZoomTransition(): ZoomContextValue {
  const value = useContext(ZoomContext);
  if (!value) throw new Error("useZoomTransition must be used inside <ZoomTransitionProvider>");
  return value;
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  backdrop: {
    backgroundColor: colors.background,
  },
  iconBox: {
    position: "absolute",
    width: BIG_SIZE,
    height: BIG_SIZE,
    alignItems: "center",
    justifyContent: "center",
  },
});
