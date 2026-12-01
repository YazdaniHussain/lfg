import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown, ZoomIn } from "react-native-reanimated";

import { colors, fontSize, radius, spacing } from "@/constants/theme";

// /pay-done (website): where Razorpay's redirect lands after our server has
// checked the payment and booked it. "Back to LFG" opens the phone app.
// (Phone browsers only open an app from a tap, so the button always works
// even when the automatic jump is blocked.)

const TEXT = {
  paid: { icon: "check-decagram", title: "Payment successful", sub: "You're booked. Your pass is waiting in LFG." },
  refunded: { icon: "cash-refund", title: "Booking not possible", sub: "Someone took the spot while you paid. Your money is being refunded in full." },
  failed: { icon: "close-octagon", title: "Payment not completed", sub: "Nothing was charged. You can try again in LFG." },
  error: { icon: "alert-circle", title: "Checking your payment", sub: "If money was taken, LFG books or refunds it automatically within minutes." },
} as const;

function safeReturn(r: string | undefined): string | null {
  if (!r) return null;
  if (/^(lfg|exp|exps):\/\//.test(r)) return r;
  if (r.startsWith(window.location.origin + "/")) return r;
  return null;
}

export default function PayDone() {
  const q = useLocalSearchParams<{ status?: string; r?: string; p?: string }>();
  const status = (q.status && q.status in TEXT ? q.status : "error") as keyof typeof TEXT;
  const back = safeReturn(q.r);
  const link = back ? back + (back.includes("?") ? "&" : "?") + new URLSearchParams({ status, p: q.p ?? "" }) : null;
  const t = TEXT[status];

  // Try to jump back on its own (works in some browsers).
  useEffect(() => {
    if (!link) return;
    const timer = setTimeout(() => {
      window.location.href = link;
    }, 600);
    return () => clearTimeout(timer);
  }, [link]);

  return (
    <View style={styles.screen}>
      <Animated.View entering={ZoomIn.duration(350)} style={[styles.badge, status !== "paid" && styles.badgeOther]}>
        <MaterialCommunityIcons name={t.icon} size={48} color={status === "paid" ? colors.onAccent : colors.text} />
      </Animated.View>
      <Animated.Text entering={FadeInDown.delay(100)} style={styles.title}>
        {t.title}
      </Animated.Text>
      <Text style={styles.sub}>{t.sub}</Text>
      {link ? (
        <Pressable onPress={() => (window.location.href = link)} style={styles.button}>
          <Text style={styles.buttonText}>Back to LFG</Text>
        </Pressable>
      ) : (
        <Text style={styles.sub}>You can close this page and open LFG.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
    padding: spacing.xl,
    backgroundColor: colors.background,
  },
  badge: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeOther: {
    backgroundColor: colors.card,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "900",
    textAlign: "center",
  },
  sub: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    textAlign: "center",
  },
  button: {
    marginTop: spacing.lg,
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl * 1.5,
  },
  buttonText: {
    color: colors.onAccent,
    fontWeight: "900",
    fontSize: fontSize.lg,
  },
});
