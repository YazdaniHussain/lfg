import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { useEffect, useState } from "react";
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, FadeIn, SlideInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar } from "@/components/avatar";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import {
  clearChatForMe,
  fetchMyChatPrefs,
  setChatCallsMuted,
  setChatFavorite,
  setChatMuted,
  setChatPinned,
  type ChatSummary,
} from "@/lib/chat";
import { buzzSuccess } from "@/lib/haptics";
import { ReportSheet } from "@/components/report-sheet";

type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];

// Long-press a chat in the Chats list: Pin / Unpin, Add to / Remove from
// favourites (the ★ filter), Mute / Unmute messages, Mute / Unmute calls
// (one-to-one chats), Report (the person or the group), Delete chat (just for you).
export function ChatRowActions({ chat, onClose, onChanged }: { chat: ChatSummary | null; onClose: () => void; onChanged: () => void }) {
  const insets = useSafeAreaInsets();
  const [prefs, setPrefs] = useState<{ muted_until: string | null; calls_muted: boolean } | null | undefined>(undefined);
  const [asking, setAsking] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const chatId = chat?.id;
  useEffect(() => {
    if (!chatId) return;
    fetchMyChatPrefs(chatId)
      .then(setPrefs)
      .catch(() => setPrefs(null));
  }, [chatId]);

  if (!chat) return null;
  if (reporting) {
    const isGroupChat = chat.other_kind === "group";
    return (
      <ReportSheet
        kind={isGroupChat ? "group" : "profile"}
        targetId={isGroupChat ? chat.id : (chat.other_id ?? "")}
        onClose={() => {
          setReporting(false);
          onClose();
        }}
      />
    );
  }
  const callsMuted = !!prefs?.calls_muted;
  const isGroup = chat.other_kind === "group";

  function close() {
    if (busy) return;
    setAsking(false);
    setError(null);
    setPrefs(undefined);
    onClose();
  }

  async function run(action: () => Promise<void>) {
    if (!chat) return;
    setBusy(true);
    setError(null);
    try {
      await action();
      buzzSuccess();
      onChanged();
      setBusy(false);
      setAsking(false);
      setPrefs(undefined);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setBusy(false);
    }
  }

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close}>
        <Animated.View
          entering={SlideInDown.duration(240).easing(Easing.out(Easing.cubic))}
          style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}
        >
          <Pressable>
            <View style={styles.head}>
              <Avatar path={chat.avatar_path} name={chat.title.replace(/^@/, "")} size={40} />
              <Text style={styles.title} numberOfLines={1}>
                {chat.title}
              </Text>
              {busy ? <ActivityIndicator color={colors.accent} /> : null}
            </View>
            {asking ? (
              <Animated.View entering={FadeIn.duration(150)} style={styles.ask}>
                <Text style={styles.askTitle}>Delete this chat?</Text>
                <Text style={styles.askText}>
                  It disappears from your list and its messages are cleared for you.{" "}
                  {isGroup ? "You stay in the group." : "They keep their copy."}
                </Text>
                <View style={styles.askRow}>
                  <Pressable style={styles.cancel} onPress={() => setAsking(false)}>
                    <Text style={styles.cancelText}>Cancel</Text>
                  </Pressable>
                  <Pressable style={styles.delete} disabled={busy} onPress={() => run(() => clearChatForMe(chat.id))}>
                    <Text style={styles.deleteText}>Delete</Text>
                  </Pressable>
                </View>
              </Animated.View>
            ) : (
              <>
                <Item
                  icon={chat.pinned ? "pin-off-outline" : "pin-outline"}
                  label={chat.pinned ? "Unpin chat" : "Pin chat"}
                  onPress={() => run(() => setChatPinned(chat.id, !chat.pinned))}
                />
                <Item
                  icon={chat.favorite ? "star-off-outline" : "star-outline"}
                  label={chat.favorite ? "Remove from favourites" : "Add to favourites"}
                  onPress={() => run(() => setChatFavorite(chat.id, !chat.favorite))}
                />
                <Item
                  icon={chat.muted ? "bell-outline" : "bell-off-outline"}
                  label={chat.muted ? "Unmute messages" : "Mute messages"}
                  onPress={() => run(() => setChatMuted(chat.id, chat.muted ? null : "infinity"))}
                />
                {!isGroup ? (
                  prefs === undefined ? (
                    <ActivityIndicator color={colors.accent} style={styles.loading} />
                  ) : (
                    <Item
                      icon={callsMuted ? "phone-outline" : "phone-off-outline"}
                      label={callsMuted ? "Unmute calls" : "Mute calls"}
                      onPress={() => run(() => setChatCallsMuted(chat.id, !callsMuted))}
                    />
                  )
                ) : null}
                {chat.other_kind === "group" || chat.other_id ? (
                  <Item
                    icon="flag-outline"
                    label={chat.other_kind === "group" ? "Report group" : "Report"}
                    danger
                    onPress={() => setReporting(true)}
                  />
                ) : null}
                <Item icon="delete-outline" label="Delete chat" danger onPress={() => setAsking(true)} />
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
    paddingTop: spacing.md,
    paddingHorizontal: spacing.md,
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingBottom: spacing.sm,
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    marginBottom: spacing.xs,
  },
  title: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "900",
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
  loading: {
    padding: spacing.md,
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
