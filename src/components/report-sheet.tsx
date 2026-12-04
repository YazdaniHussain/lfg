import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, { FadeIn, SlideInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors, fontSize, noFocusRing, radius, spacing } from "@/constants/theme";
import { buzzSuccess } from "@/lib/haptics";
import { REPORT_REASONS, reportContent, reportUser, type ReportKind, type ReportReason } from "@/lib/safety";

const WHAT: Record<ReportKind, string> = {
  post: "post",
  story: "story",
  post_comment: "comment",
  story_comment: "comment",
  message: "message",
  profile: "account",
  group: "group",
};

// Report something: pick a reason (one tap), add details if you like, send.
// Nobody is told who reported. 3 reports hide a post / story / comment.
// Render it only while it's open (each open starts fresh).
// targetId: what's reported; or username: a player's account from their profile page.
export function ReportSheet({
  kind,
  targetId,
  username,
  onClose,
}: {
  kind: ReportKind;
  targetId?: string;
  username?: string;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<null | "hidden" | "reported">(null);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (!reason) return;
    setBusy(true);
    setError(null);
    try {
      setDone(username ? await reportUser(username, reason, details) : await reportContent(kind, targetId ?? "", reason, details));
      buzzSuccess();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't send the report.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.flex1} behavior="padding">
        <Pressable style={styles.backdrop} onPress={onClose}>
          <Animated.View entering={SlideInDown.duration(220)} style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
            <Pressable style={styles.gap}>
              {done ? (
                <Animated.View entering={FadeIn} style={styles.done}>
                  <MaterialCommunityIcons name="shield-check-outline" size={44} color={colors.accent} />
                  <Text style={styles.title}>Thanks for telling us</Text>
                  <Text style={styles.hint}>
                    {done === "hidden"
                      ? `Enough people reported this ${WHAT[kind]}, so it's hidden now.`
                      : `We'll look at this ${WHAT[kind]}. The person isn't told who reported it.`}
                    {kind === "message" || kind === "profile" ? " You can also block them from the chat's ⋯ menu." : ""}
                    {kind === "group" ? " You can also leave the group from its details." : ""}
                  </Text>
                  <Pressable style={styles.send} onPress={onClose}>
                    <Text style={styles.sendText}>Done</Text>
                  </Pressable>
                </Animated.View>
              ) : (
                <>
                  <Text style={styles.title}>Report this {WHAT[kind]}</Text>
                  <Text style={styles.hint}>Why? The person won&apos;t know it was you.</Text>
                  <View style={styles.reasons}>
                    {REPORT_REASONS.map((r) => (
                      <Pressable key={r.id} onPress={() => setReason(r.id)} style={[styles.reason, reason === r.id && styles.reasonOn]}>
                        <MaterialCommunityIcons
                          name={reason === r.id ? "radiobox-marked" : "radiobox-blank"}
                          size={18}
                          color={reason === r.id ? colors.accent : colors.textMuted}
                        />
                        <Text style={styles.reasonText}>{r.label}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <TextInput
                    value={details}
                    onChangeText={setDetails}
                    placeholder="Anything else we should know? (optional)"
                    placeholderTextColor={colors.textMuted}
                    maxLength={500}
                    multiline
                    style={[styles.input, noFocusRing]}
                  />
                  {error ? <Text style={styles.error}>{error}</Text> : null}
                  <Pressable style={[styles.send, styles.danger, !reason && styles.off]} onPress={send} disabled={!reason || busy}>
                    {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.dangerText}>Send report</Text>}
                  </Pressable>
                </>
              )}
            </Pressable>
          </Animated.View>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex1: {
    flex: 1,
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
  },
  gap: {
    gap: spacing.sm,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "900",
  },
  hint: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    textAlign: "center",
  },
  reasons: {
    gap: 2,
  },
  reason: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: 9,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
  },
  reasonOn: {
    backgroundColor: colors.accentSurface,
  },
  reasonText: {
    color: colors.text,
    fontWeight: "700",
    fontSize: fontSize.sm,
  },
  input: {
    color: colors.text,
    fontSize: fontSize.sm,
    minHeight: 56,
    maxHeight: 110,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    padding: spacing.md,
    textAlignVertical: "top",
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.sm,
  },
  send: {
    marginTop: spacing.xs,
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: spacing.md,
    alignItems: "center",
    alignSelf: "stretch",
  },
  sendText: {
    color: colors.onAccent,
    fontWeight: "900",
  },
  danger: {
    backgroundColor: colors.danger,
  },
  dangerText: {
    color: "#FFFFFF",
    fontWeight: "900",
  },
  off: {
    opacity: 0.4,
  },
  done: {
    alignItems: "center",
    gap: spacing.sm,
  },
});
