import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import type { ComponentProps, ReactNode } from "react";
import { useEffect, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import Animated, { FadeInDown, SlideInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PinPad } from "@/components/chat/chat-lock";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { hasChatPin, resetChatPin, setChatPin, setMyChatSettings } from "@/lib/chat";
import { buzzSuccess } from "@/lib/haptics";

type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];

// ☰ -> Chat settings: read receipts for all chats, notification banners,
// the chat lock PIN, and the hidden / archived chat lists.
export default function ChatSettingsScreen() {
  const { profile, refreshProfile } = useAuth();
  const [hasPin, setHasPin] = useState<boolean | null>(null);
  const [pinStep, setPinStep] = useState<null | "old" | "new" | "confirm">(null);
  const [oldPin, setOldPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    hasChatPin()
      .then(setHasPin)
      .catch(() => setHasPin(false));
  }, []);

  async function toggle(which: "readReceipts" | "notificationsOn", value: boolean) {
    setError(null);
    try {
      await setMyChatSettings({ [which]: value });
      await refreshProfile();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save.");
    }
  }

  // Set / change PIN: (current PIN) -> new PIN -> the same again.
  async function onPin(pin: string) {
    setError(null);
    if (pinStep === "old") {
      setOldPin(pin);
      setPinStep("new");
    } else if (pinStep === "new") {
      setNewPin(pin);
      setPinStep("confirm");
    } else if (pinStep === "confirm") {
      if (pin !== newPin) {
        setError("The PINs don't match. Try again.");
        setPinStep("new");
        return;
      }
      setBusy(true);
      try {
        await setChatPin(oldPin, pin);
        buzzSuccess();
        setHasPin(true);
        setPinStep(null);
        setMessage("Chat PIN saved. Lock a chat from its details page.");
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn't save the PIN.");
        setPinStep(hasPin ? "old" : "new");
      } finally {
        setBusy(false);
      }
    }
  }

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Section title="Privacy" delay={0}>
          <Toggle
            icon="check-all"
            title="Read receipts"
            hint="Off: people don't see when you've read their messages, and you don't see theirs. You can change it for one chat on its details page."
            value={profile?.read_receipts ?? true}
            onChange={(v) => toggle("readReceipts", v)}
          />
        </Section>

        <Section title="Notifications" delay={1}>
          <Toggle
            icon="bell-ring-outline"
            title="Notification pop-ups"
            hint="Off: no pop-up banners inside LFG. Everything still collects on the bell. Mute one chat from its details page."
            value={profile?.notifications_on ?? true}
            onChange={(v) => toggle("notificationsOn", v)}
          />
        </Section>

        <Section title="Chat lock" delay={2}>
          <Text style={styles.hint}>
            A PIN for locked chats (phones can also use your fingerprint or face). Locked chats show no preview in your list.
          </Text>
          {hasPin === null ? (
            <ActivityIndicator color={colors.accent} />
          ) : (
            <View style={styles.row}>
              <Pressable
                style={styles.button}
                onPress={() => {
                  setError(null);
                  setMessage(null);
                  setOldPin("");
                  setPinStep(hasPin ? "old" : "new");
                }}
              >
                <Text style={styles.buttonText}>{hasPin ? "Change PIN" : "Set PIN"}</Text>
              </Pressable>
              {hasPin ? (
                <Pressable
                  style={styles.ghost}
                  onPress={async () => {
                    await resetChatPin();
                    setHasPin(false);
                    setMessage("PIN removed. All your locked chats are unlocked now.");
                  }}
                >
                  <Text style={styles.ghostText}>Remove PIN (unlocks all chats)</Text>
                </Pressable>
              ) : null}
            </View>
          )}
          {message ? <Text style={styles.ok}>{message}</Text> : null}
        </Section>

        <Section title="Chat lists" delay={3}>
          <Link icon="archive-outline" title="Archived chats" onPress={() => router.push({ pathname: "/hidden-chats", params: { list: "archived" } })} />
          <Link icon="eye-off-outline" title="Hidden chats" onPress={() => router.push("/hidden-chats")} />
        </Section>
        {error && !pinStep ? <Text style={styles.error}>{error}</Text> : null}
      </ScrollView>

      {/* PIN pad sheet */}
      <Modal visible={pinStep !== null} transparent animationType="none" statusBarTranslucent onRequestClose={() => setPinStep(null)}>
        <Pressable style={styles.backdrop} onPress={() => setPinStep(null)}>
          <Animated.View entering={SlideInDown.duration(240)} style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
            <Pressable>
              <Text style={styles.sheetTitle}>
                {pinStep === "old" ? "Enter your current PIN" : pinStep === "new" ? "Choose a 4-digit PIN" : "Enter it again"}
              </Text>
              <PinPad key={pinStep ?? "x"} busy={busy} error={error} onDone={onPin} />
            </Pressable>
          </Animated.View>
        </Pressable>
      </Modal>
    </View>
  );
}

function Section({ title, delay, children }: { title: string; delay: number; children: ReactNode }) {
  return (
    <Animated.View entering={FadeInDown.delay(delay * 70).duration(260)} style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </Animated.View>
  );
}

function Toggle(props: { icon: IconName; title: string; hint: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={styles.toggle}>
      <MaterialCommunityIcons name={props.icon} size={22} color={colors.accent} />
      <View style={styles.flex1}>
        <Text style={styles.toggleTitle}>{props.title}</Text>
        <Text style={styles.hint}>{props.hint}</Text>
      </View>
      <Switch value={props.value} onValueChange={props.onChange} trackColor={{ false: colors.border, true: colors.accent }} thumbColor={colors.text} />
    </View>
  );
}

function Link({ icon, title, onPress }: { icon: IconName; title: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
      <MaterialCommunityIcons name={icon} size={22} color={colors.text} />
      <Text style={[styles.toggleTitle, styles.flex1]}>{title}</Text>
      <MaterialCommunityIcons name="chevron-right" size={22} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  section: {
    padding: spacing.md,
    gap: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "900",
  },
  toggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  flex1: {
    flex: 1,
    gap: 2,
  },
  toggleTitle: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  hint: {
    color: colors.textMuted,
    fontSize: 12,
  },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  button: {
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  buttonText: {
    color: colors.onAccent,
    fontWeight: "900",
  },
  ghost: {
    borderColor: colors.border,
    borderWidth: 1.5,
    borderRadius: radius.pill,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  ghostText: {
    color: colors.danger,
    fontWeight: "800",
  },
  ok: {
    color: colors.accent,
    fontWeight: "700",
  },
  link: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
  },
  pressed: {
    opacity: 0.6,
  },
  error: {
    color: colors.danger,
    textAlign: "center",
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
    alignItems: "center",
  },
  sheetTitle: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "900",
    textAlign: "center",
  },
});
