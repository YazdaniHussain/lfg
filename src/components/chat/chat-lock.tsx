import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as LocalAuthentication from "expo-local-authentication";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withSequence, withTiming, ZoomIn } from "react-native-reanimated";

import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { checkChatPin } from "@/lib/chat";
import { buzzSuccess, tapLight } from "@/lib/haptics";

// Phones: fingerprint / face (the phone's own lock). Returns false if the
// phone has none set up, or the person cancels.
export async function unlockWithBiometrics(reason: string): Promise<boolean> {
  if (Platform.OS === "web") return false;
  try {
    if (!(await LocalAuthentication.hasHardwareAsync()) || !(await LocalAuthentication.isEnrolledAsync())) return false;
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: reason, cancelLabel: "Use PIN", disableDeviceFallback: true });
    return r.success;
  } catch {
    return false;
  }
}

// A locked chat: fingerprint first (phones), else the chat PIN.
export function ChatLockGate({ title, onUnlocked }: { title: string; onUnlocked: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Ask for the fingerprint once when the lock screen opens (the latest
  // onUnlocked is kept in a ref, so a redraw doesn't ask again).
  const unlockedRef = useRef(onUnlocked);
  useEffect(() => {
    unlockedRef.current = onUnlocked;
  }, [onUnlocked]);
  useEffect(() => {
    unlockWithBiometrics(`Unlock your chat with ${title}`).then((ok) => {
      if (ok) {
        buzzSuccess();
        unlockedRef.current();
      }
    });
  }, [title]);

  async function tryPin(pin: string) {
    setBusy(true);
    setError(null);
    try {
      if (await checkChatPin(pin)) {
        buzzSuccess();
        unlockedRef.current();
      } else {
        setError("Wrong PIN.");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't check the PIN.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.gate}>
      <Animated.View entering={ZoomIn.duration(300)} style={styles.lock}>
        <MaterialCommunityIcons name="lock" size={36} color={colors.onAccent} />
      </Animated.View>
      <Text style={styles.title}>Locked chat</Text>
      <Text style={styles.sub}>Enter your chat PIN to open your chat with {title}.</Text>
      <PinPad busy={busy} error={error} onDone={tryPin} />
      <Pressable onPress={() => router.push("/chat-settings")} hitSlop={10}>
        <Text style={styles.link}>Forgot PIN?</Text>
      </Pressable>
    </View>
  );
}

// 4-6 digit PIN pad (dots + number keys). Calls onDone with the digits.
export function PinPad({
  busy,
  error,
  onDone,
  length = 4,
}: {
  busy: boolean;
  error: string | null;
  onDone: (pin: string) => void;
  length?: number;
}) {
  const [pin, setPin] = useState("");
  const shake = useSharedValue(0);
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.get() }] }));

  // Wrong PIN: shake the dots and clear them.
  const [lastError, setLastError] = useState<string | null>(null);
  if (error !== lastError) {
    setLastError(error);
    if (error) setPin("");
  }
  useEffect(() => {
    if (error)
      shake.set(
        withSequence(
          withTiming(-10, { duration: 50 }),
          withTiming(10, { duration: 50 }),
          withTiming(-6, { duration: 50 }),
          withTiming(0, { duration: 50 }),
        ),
      );
  }, [error, shake]);

  function press(d: string) {
    if (busy) return;
    tapLight();
    const next = (pin + d).slice(0, length);
    setPin(next);
    if (next.length === length) onDone(next);
  }

  return (
    <View style={styles.pad}>
      <Animated.View style={[styles.dots, shakeStyle]}>
        {Array.from({ length }, (_, i) => (
          <View key={i} style={[styles.dot, i < pin.length && styles.dotOn]} />
        ))}
      </Animated.View>
      {busy ? (
        <ActivityIndicator color={colors.accent} />
      ) : error ? (
        <Animated.Text entering={FadeIn} style={styles.error}>
          {error}
        </Animated.Text>
      ) : (
        <View style={styles.errorSpace} />
      )}
      <View style={styles.keys}>
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "<"].map((k) =>
          k === "" ? (
            <View key="blank" style={styles.key} />
          ) : (
            <Pressable
              key={k}
              onPress={() => (k === "<" ? setPin((p) => p.slice(0, -1)) : press(k))}
              style={({ pressed }) => [styles.key, pressed && styles.keyPressed]}
              accessibilityLabel={k === "<" ? "Delete" : k}
            >
              {k === "<" ? (
                <MaterialCommunityIcons name="backspace-outline" size={24} color={colors.text} />
              ) : (
                <Text style={styles.keyText}>{k}</Text>
              )}
            </Pressable>
          ),
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  gate: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    padding: spacing.xl,
  },
  lock: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "900",
  },
  sub: {
    color: colors.textMuted,
    textAlign: "center",
  },
  link: {
    color: colors.accent,
    fontWeight: "800",
    marginTop: spacing.md,
  },
  pad: {
    alignItems: "center",
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  dots: {
    flexDirection: "row",
    gap: spacing.md,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: colors.textMuted,
  },
  dotOn: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  error: {
    color: colors.danger,
    fontWeight: "700",
  },
  errorSpace: {
    height: 18,
  },
  keys: {
    width: 260,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: spacing.md,
  },
  key: {
    width: 72,
    height: 60,
    borderRadius: radius.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  keyPressed: {
    backgroundColor: colors.card,
  },
  keyText: {
    color: colors.text,
    fontSize: 26,
    fontWeight: "800",
  },
});
