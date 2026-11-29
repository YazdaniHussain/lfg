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

export const FAKE_PAYMENT_MS = 1000;

// Full-screen "Processing payment..." with a bar that fills in 1 second
// and a softly pulsing card icon. Payment is simulated (see CLAUDE.md).
export function PaymentProgress({ amount }: { amount: number }) {
  const fill = useSharedValue(0);
  const pulse = useSharedValue(1);

  useEffect(() => {
    tapLight(); // phones: a small tap as payment starts
    fill.set(withTiming(1, { duration: FAKE_PAYMENT_MS, easing: Easing.inOut(Easing.quad) }));
    pulse.set(withRepeat(withSequence(withTiming(1.12, { duration: 350 }), withTiming(1, { duration: 350 })), -1));
  }, [fill, pulse]);

  const barStyle = useAnimatedStyle(() => ({ width: `${fill.get() * 100}%` }));
  const iconStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.get() }] }));

  return (
    <Animated.View entering={FadeIn.duration(200)} style={styles.screen}>
      <Animated.View style={[styles.iconCircle, iconStyle]}>
        <MaterialCommunityIcons name="credit-card-fast-outline" size={44} color={colors.onAccent} />
      </Animated.View>
      <Text style={styles.title}>Processing payment...</Text>
      <Text style={styles.amount}>{formatRupees(amount)}</Text>
      <View style={styles.track}>
        <Animated.View style={[styles.bar, barStyle]} />
      </View>
      <Text style={styles.note}>Demo payment. No real money is charged.</Text>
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
