import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown, ZoomIn } from "react-native-reanimated";

import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { openCheckout, openCheckoutRedirect } from "@/lib/checkout.web";
import { formatRupees } from "@/lib/pricing";

// /pay (website): the phone app opens this page in its in-app browser to show
// Razorpay's checkout, then sends the result back to the app. No login here:
// the page only carries the Razorpay order; the app checks the payment with
// our server afterwards.
//
// Only links back into the LFG app are allowed as the return address, so
// this page can't be used to send people somewhere else.
function safeReturn(r: string | undefined): string | null {
  if (!r) return null;
  if (/^(lfg|exp|exps):\/\//.test(r)) return r;
  if (r.startsWith(window.location.origin + "/")) return r;
  return null;
}

export default function PayPage() {
  const q = useLocalSearchParams<{ k?: string; o?: string; p?: string; a?: string; d?: string; r?: string }>();
  const back = safeReturn(q.r);
  const amount = Number(q.a) || 0;
  const valid = !!(q.k && q.o && q.p && amount > 0 && back);
  const [state, setState] = useState<"paying" | "returning" | "error">("paying");

  // Back to the app with the result (or "cancelled").
  const finish = useCallback(
    (params: Record<string, string>) => {
      if (!back) return;
      setState("returning");
      window.location.href = back + (back.includes("?") ? "&" : "?") + new URLSearchParams(params).toString();
    },
    [back]
  );

  const { k, o, p, d } = q;
  const pay = useCallback(async () => {
    if (!valid) return;
    setState("paying");
    try {
      const options = { keyId: k!, orderId: o!, paymentId: p!, amount, description: d ?? "LFG" };
      if (back && !back.startsWith(window.location.origin)) {
        // Opened by the phone app: redirect mode. Razorpay sends the result to
        // our server (pay-callback), which books it and shows "Back to LFG".
        const callback =
          `${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/pay-callback?` +
          new URLSearchParams({ p: p!, r: back, w: window.location.origin }).toString();
        await openCheckoutRedirect(options, callback);
        return;
      }
      const result = await openCheckout(options);
      finish(result.status === "paid" ? { ...result } : { status: "cancelled" });
    } catch {
      setState("error");
    }
  }, [valid, k, o, p, d, amount, back, finish]);

  // Open Razorpay as soon as the page loads.
  useEffect(() => {
    const t = setTimeout(pay, 300);
    return () => clearTimeout(t);
  }, [pay]);

  return (
    <View style={styles.screen}>
      <Animated.View entering={ZoomIn.duration(300)} style={styles.badge}>
        <MaterialCommunityIcons name="shield-lock" size={40} color={colors.onAccent} />
      </Animated.View>
      <Animated.Text entering={FadeInDown.delay(80)} style={styles.title}>
        Secure payment
      </Animated.Text>
      {valid ? (
        <>
          <Text style={styles.amount}>{formatRupees(amount)}</Text>
          <Text style={styles.sub}>{q.d}</Text>
          {state === "error" ? (
            <Text style={styles.error}>Couldn&apos;t open the payment window. Check your internet.</Text>
          ) : (
            <View style={styles.row}>
              <ActivityIndicator color={colors.accent} />
              <Text style={styles.sub}>{state === "returning" ? "Going back to LFG..." : "Opening Razorpay..."}</Text>
            </View>
          )}
          <Pressable onPress={pay} style={styles.button}>
            <Text style={styles.buttonText}>Pay {formatRupees(amount)}</Text>
          </Pressable>
          <Pressable onPress={() => finish({ status: "cancelled" })} hitSlop={10}>
            <Text style={styles.cancel}>Cancel and go back to LFG</Text>
          </Pressable>
        </>
      ) : (
        <Text style={styles.error}>This payment link isn&apos;t valid. Start the payment again from the LFG app.</Text>
      )}
      <Text style={styles.note}>Payments by Razorpay. Test mode: no real money is charged.</Text>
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
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "900",
  },
  amount: {
    color: colors.accent,
    fontSize: 40,
    fontWeight: "900",
  },
  sub: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    textAlign: "center",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  button: {
    marginTop: spacing.md,
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
  },
  buttonText: {
    color: colors.onAccent,
    fontWeight: "900",
    fontSize: fontSize.md,
  },
  cancel: {
    color: colors.textMuted,
    fontWeight: "700",
  },
  error: {
    color: colors.danger,
    textAlign: "center",
  },
  note: {
    color: colors.textMuted,
    fontSize: 11,
    marginTop: spacing.lg,
    textAlign: "center",
  },
});
