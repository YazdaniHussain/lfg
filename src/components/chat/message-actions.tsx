import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import type { ComponentProps } from "react";
import { useState } from "react";
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, SlideInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors, fontSize, radius, spacing } from "@/constants/theme";
import type { ChatMessage } from "@/lib/chat";

type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];

export const EDIT_WINDOW_MS = 15 * 60 * 1000; // same 15 minutes as edit_chat_message

type Props = {
  message: ChatMessage | null; // the long-pressed message (null = closed)
  mine: boolean;
  now: number;
  onClose: () => void;
  onEdit: (m: ChatMessage) => void;
  onDeleteForMe: (m: ChatMessage) => Promise<void>;
  onDeleteForEveryone: (m: ChatMessage) => Promise<void>;
};

// Long-press a message: Copy, Edit (own text, 15 minutes), Delete for me,
// Delete for everyone (own messages). Deleting asks once more first.
export function MessageActions({ message, mine, now, onClose, onEdit, onDeleteForMe, onDeleteForEveryone }: Props) {
  const insets = useSafeAreaInsets();
  const [asking, setAsking] = useState<"me" | "everyone" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!message) return null;

  const canEdit = mine && message.kind === "text" && now - new Date(message.created_at).getTime() < EDIT_WINDOW_MS;
  const close = () => {
    if (busy) return;
    setAsking(null);
    setError(null);
    onClose();
  };

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      setAsking(null);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close}>
        <Animated.View entering={SlideInDown.duration(240).easing(Easing.out(Easing.cubic))} style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
          <Pressable>
            {asking ? (
              <View style={styles.ask}>
                <Text style={styles.askTitle}>{asking === "everyone" ? "Delete for everyone?" : "Delete for you?"}</Text>
                <Text style={styles.askText}>
                  {asking === "everyone"
                    ? "Both of you will see \"Message deleted\". This can't be undone."
                    : "It disappears only on your side. The other person still sees it."}
                </Text>
                <View style={styles.askRow}>
                  <Pressable style={styles.cancel} onPress={() => setAsking(null)}>
                    <Text style={styles.cancelText}>Cancel</Text>
                  </Pressable>
                  <Pressable
                    style={styles.delete}
                    disabled={busy}
                    onPress={() => run(() => (asking === "everyone" ? onDeleteForEveryone(message) : onDeleteForMe(message)))}
                  >
                    {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.deleteText}>Delete</Text>}
                  </Pressable>
                </View>
              </View>
            ) : (
              <>
                {message.kind === "text" && !message.deleted_at ? (
                  <Item icon="content-copy" label="Copy" onPress={() => run(() => Clipboard.setStringAsync(message.body ?? "").then(() => {}))} />
                ) : null}
                {canEdit ? (
                  <Item
                    icon="pencil-outline"
                    label="Edit"
                    onPress={() => {
                      onEdit(message);
                      onClose();
                    }}
                  />
                ) : null}
                <Item icon="eye-off-outline" label="Delete for me" danger onPress={() => setAsking("me")} />
                {mine && !message.deleted_at ? (
                  <Item icon="delete-outline" label="Delete for everyone" danger onPress={() => setAsking("everyone")} />
                ) : null}
              </>
            )}
            {error ? <Text style={styles.error}>{error}</Text> : null}
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

function Item({ icon, label, onPress, danger }: { icon: IconName; label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}>
      <MaterialCommunityIcons name={icon} size={22} color={danger ? colors.danger : colors.text} />
      <Text style={[styles.itemText, danger && styles.danger]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderColor: colors.border,
    borderWidth: 1,
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
  },
  itemPressed: {
    backgroundColor: colors.border,
  },
  itemText: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "700",
  },
  danger: {
    color: colors.danger,
  },
  ask: {
    gap: spacing.sm,
    padding: spacing.sm,
  },
  askTitle: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "900",
  },
  askText: {
    color: colors.textMuted,
    fontSize: fontSize.md,
  },
  askRow: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  cancel: {
    flex: 1,
    alignItems: "center",
    paddingVertical: spacing.md,
    borderRadius: radius.pill,
    borderColor: colors.border,
    borderWidth: 1,
  },
  cancelText: {
    color: colors.text,
    fontWeight: "800",
  },
  delete: {
    flex: 1,
    alignItems: "center",
    paddingVertical: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.danger,
  },
  deleteText: {
    color: "#FFFFFF",
    fontWeight: "900",
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.sm,
    textAlign: "center",
    padding: spacing.sm,
  },
});
