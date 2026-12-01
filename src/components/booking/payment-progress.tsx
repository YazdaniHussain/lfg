import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";

import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { tapLight } from "@/lib/haptics";
import { formatRupees } from "@/lib/pricing";

// Full-screen "Waiting for payment..." while Razorpay's checkout is open and
// our server confirms it: a bar that keeps sliding and a softly pulsing icon.
export function PaymentProgress({ amount }: { amount: number }) {
  const fill = useSharedValue(0);
  const pulse = useSharedValue(1);

  useEffect(() => {
    tapLight(); // phones: a small tap as payment starts
    fill.set(withRepeat(withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.quad) }), -1, true));
    pulse.set(withRepeat(withSequence(withTiming(1.12, { duration: 350 }), withTiming(1, { duration: 350 })), -1));
  }, [fill, pulse]);

  const barStyle = useAnimatedStyle(() => ({ width: `${fill.get() * 100}%` }));
  const iconStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.get() }] }));

  return (
    <Animated.View entering={FadeIn.duration(200)} style={styles.screen}>
      <Animated.View style={[styles.iconCircle, iconStyle]}>
        <MaterialCommunityIcons name="credit-card-fast-outline" size={44} color={colors.onAccent} />
      </Animated.View>
      <Text style={styles.title}>Waiting for payment...</Text>
      <Text style={styles.amount}>{formatRupees(amount)}</Text>
      <View style={styles.track}>
        <Animated.View style={[styles.bar, barStyle]} />
      </View>
      <Text style={styles.note}>Secure payment by Razorpay (test mode: no real money). Don&apos;t close the app.</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
    gap: spacing.md,
  },
  iconCircle: {
    width: 96,
    height: 96,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.md,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "800",
  },
  amount: {
    color: colors.accent,
    fontSize: 40,
    fontWeight: "900",
  },
  track: {
    width: "80%",
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.border,
    overflow: "hidden",
    marginTop: spacing.md,
  },
  bar: {
    height: "100%",
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
  },
  note: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    marginTop: spacing.sm,
  },
});
