import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import type { ComponentProps } from "react";
import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, FadeIn, SlideInDown, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EmojiGrid } from "@/components/chat/emoji-grid";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import type { ChatMessage } from "@/lib/chat";
import { formatClock, formatDay } from "@/lib/time";
import { ReportSheet } from "@/components/report-sheet";

type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];

export const EDIT_WINDOW_MS = 15 * 60 * 1000; // same 15 minutes as edit_chat_message

// The quick reactions on top of the sheet ("+" opens every emoji).
const QUICK = ["❤️", "😂", "🔥", "😮", "😢", "👍"];

// What "Info" shows about one message.
export type MessageInfo = {
  seen: "seen" | "sent" | "off" | "theirs" | "group"; // off = read receipts are off in this chat
  seenBy?: string[]; // groups: who has seen it (people who allow read receipts)
  reactions: { emoji: string; who: string }[];
};

type Props = {
  message: ChatMessage | null; // the long-pressed message (null = closed)
  mine: boolean;
  now: number;
  onClose: () => void;
  onEdit: (m: ChatMessage) => void;
  onDeleteForMe: (m: ChatMessage) => Promise<void>;
  onDeleteForEveryone: (m: ChatMessage) => Promise<void>;
  myReaction: string | null; // my current emoji on this message
  info: MessageInfo | null;
  onReact: (m: ChatMessage, emoji: string | null) => Promise<void>;
  onReply: (m: ChatMessage) => void;
  onPin: (m: ChatMessage, pin: boolean) => Promise<void>;
};

// Long-press a message: react with an emoji, Reply, Pin, Info, Copy, Edit
// (own text, 15 minutes), Delete for me, Delete for everyone (own messages).
// Deleting asks once more first.
export function MessageActions(props: Props) {
  const { message, mine, now, onClose, onEdit, onDeleteForMe, onDeleteForEveryone } = props;
  const insets = useSafeAreaInsets();
  const [asking, setAsking] = useState<"me" | "everyone" | null>(null);
  const [view, setView] = useState<"menu" | "info" | "emoji">("menu");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  if (!message) return null;
  if (reporting) {
    return (
      <ReportSheet
        kind="message"
        targetId={message.id}
        onClose={() => {
          setReporting(false);
          onClose();
        }}
      />
    );
  }

  const canEdit = mine && message.kind === "text" && now - new Date(message.created_at).getTime() < EDIT_WINDOW_MS;
  const close = () => {
    if (busy) return;
    setAsking(null);
    setView("menu");
    setError(null);
    onClose();
  };
  const isEvent = message.kind === "event";

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      setAsking(null);
      setView("menu");
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={close}>
      {/* moves the sheet up with the keyboard (emoji search) */}
      <KeyboardAvoidingView style={styles.flex1} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <Pressable style={styles.backdrop} onPress={close}>
          <Animated.View
            entering={SlideInDown.duration(240).easing(Easing.out(Easing.cubic))}
            style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}
          >
            <Pressable>
              {asking ? (
                <View style={styles.ask}>
                  <Text style={styles.askTitle}>{asking === "everyone" ? "Delete for everyone?" : "Delete for you?"}</Text>
                  <Text style={styles.askText}>
                    {asking === "everyone"
                      ? 'Both of you will see "Message deleted". This can\'t be undone.'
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
                  {view === "info" && props.info ? (
                    <Info message={message} info={props.info} />
                  ) : view === "emoji" ? (
                    <EmojiGrid onPick={(e) => run(() => props.onReact(message, e))} />
                  ) : (
                    <>
                      {/* React: tap an emoji (tap yours again to remove it) */}
                      {!message.deleted_at && !isEvent ? (
                        <View style={styles.emojiBar}>
                          {QUICK.map((e, i) => (
                            <Animated.View key={e} entering={ZoomIn.delay(i * 35).duration(200)}>
                              <Pressable
                                onPress={() => run(() => props.onReact(message, props.myReaction === e ? null : e))}
                                style={[styles.emojiButton, props.myReaction === e && styles.emojiOn]}
                              >
                                <Text style={styles.emoji}>{e}</Text>
                              </Pressable>
                            </Animated.View>
                          ))}
                          <Pressable onPress={() => setView("emoji")} style={styles.emojiButton} accessibilityLabel="All emojis">
                            <MaterialCommunityIcons name="plus" size={22} color={colors.text} />
                          </Pressable>
                        </View>
                      ) : null}
                      {!message.deleted_at && !isEvent ? (
                        <Item
                          icon="reply-outline"
                          label="Reply"
                          onPress={() => {
                            props.onReply(message);
                            close();
                          }}
                        />
                      ) : null}
                      {!message.deleted_at && !isEvent ? (
                        <Item
                          icon={message.pinned_at ? "pin-off-outline" : "pin-outline"}
                          label={message.pinned_at ? "Unpin" : "Pin"}
                          onPress={() => run(() => props.onPin(message, !message.pinned_at))}
                        />
                      ) : null}
                      {!isEvent ? <Item icon="information-outline" label="Info" onPress={() => setView("info")} /> : null}
                      {message.kind === "text" && !message.deleted_at ? (
                        <Item
                          icon="content-copy"
                          label="Copy"
                          onPress={() => run(() => Clipboard.setStringAsync(message.body ?? "").then(() => {}))}
                        />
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
                      {!mine && !isEvent && !message.deleted_at ? (
                        <Item icon="flag-outline" label="Report" danger onPress={() => setReporting(true)} />
                      ) : null}
                      {!isEvent ? <Item icon="eye-off-outline" label="Delete for me" danger onPress={() => setAsking("me")} /> : null}
                      {mine && !message.deleted_at && !isEvent ? (
                        <Item icon="delete-outline" label="Delete for everyone" danger onPress={() => setAsking("everyone")} />
                      ) : null}
                    </>
                  )}
                </>
              )}
              {error ? <Text style={styles.error}>{error}</Text> : null}
            </Pressable>
          </Animated.View>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// Message info: when it was sent, whether it was seen, who reacted.
function Info({ message, info }: { message: ChatMessage; info: MessageInfo }) {
  const seenText =
    info.seen === "seen"
      ? "✓✓ Seen"
      : info.seen === "sent"
        ? "✓ Sent, not seen yet"
        : info.seen === "off"
          ? "Read receipts are off in this chat"
          : info.seen === "group"
            ? info.seenBy?.length
              ? `Seen by ${info.seenBy.join(", ")}`
              : "Not seen yet"
            : "Their message";
  return (
    <Animated.View entering={FadeIn.duration(150)} style={styles.info}>
      <Text style={styles.infoTitle}>Message info</Text>
      <InfoRow icon="clock-outline" text={`Sent ${formatDay(message.created_at)}, ${formatClock(message.created_at)}`} />
      <InfoRow icon="check-all" text={seenText} />
      {message.disappears_at ? (
        <InfoRow icon="timer-sand" text={`Disappears ${formatDay(message.disappears_at)}, ${formatClock(message.disappears_at)}`} />
      ) : null}
      {message.pinned_at ? <InfoRow icon="pin" text="Pinned in this chat" /> : null}
      {info.reactions.length ? (
        info.reactions.map((r) => <InfoRow key={r.who} icon="emoticon-outline" text={`${r.emoji}  ${r.who}`} />)
      ) : (
        <InfoRow icon="emoticon-outline" text="No reactions yet" />
      )}
    </Animated.View>
  );
}

function InfoRow({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.infoRow}>
      <MaterialCommunityIcons name={icon} size={18} color={colors.textMuted} />
      <Text style={styles.infoText}>{text}</Text>
    </View>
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
  emojiBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    marginBottom: spacing.xs,
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
  },
  emojiButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
  emojiOn: {
    backgroundColor: colors.accentSurface,
    borderColor: colors.accent,
    borderWidth: 1.5,
  },
  emoji: {
    fontSize: 24,
  },
  info: {
    gap: spacing.sm,
    padding: spacing.sm,
  },
  infoTitle: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "900",
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  infoText: {
    color: colors.text,
    fontSize: fontSize.md,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.sm,
    textAlign: "center",
    padding: spacing.sm,
  },
});
