import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, { FadeIn, FadeOut, LinearTransition, SlideInDown, ZoomIn } from "react-native-reanimated";

import { colors, fontSize, noFocusRing, radius, spacing } from "@/constants/theme";
import {
  cancelScheduledMessage,
  fetchScheduledMessages,
  BUBBLE_STYLES,
  MESSAGE_EFFECTS,
  scheduleMessage,
  sendEffectMessage,
  type BubbleStyle,
  type MessageEffect,
  type ScheduledMessage,
} from "@/lib/chat";
import { buzzSuccess } from "@/lib/haptics";
import { formatClock, formatDay } from "@/lib/time";

const MINUTES = [0, 15, 30, 45];

// Next 7 days at midnight (local).
function nextDays(): Date[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Array.from({ length: 7 }, (_, i) => new Date(today.getTime() + i * 86400000));
}
const dayLabel = (d: Date, i: number) =>
  i === 0 ? "Today" : i === 1 ? "Tomorrow" : d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric" });
const hourLabel = (h: number) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "AM" : "PM"}`;

// "Special message": the text, an effect (plays full screen for them) and
// Now / Later (a day, an hour, a quarter). All in one small sheet.
export function SpecialMessageSheet({
  open,
  conversationId,
  initialText,
  bottomSpace,
  onClose,
  onDone,
}: {
  open: boolean;
  conversationId: string;
  initialText: string;
  bottomSpace: number;
  onClose: () => void;
  onDone: (sent: { effect: MessageEffect | null; scheduled: boolean; id?: string }) => void;
}) {
  const [text, setText] = useState(initialText);
  const [effect, setEffect] = useState<MessageEffect | null>(null);
  const [bubble, setBubble] = useState<BubbleStyle | null>("glow");
  const [later, setLater] = useState(false);
  const days = nextDays();
  const [day, setDay] = useState(0);
  const now = new Date();
  const [firstHour] = useState((now.getHours() + 1) % 24);
  const [hour, setHour] = useState(firstHour);
  const [minute, setMinute] = useState(0);
  const [openedAt] = useState(() => Date.now()); // when the sheet opened
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const when = new Date(days[day].getTime() + hour * 3600000 + minute * 60000);
  const tooSoon = later && when.getTime() < openedAt + 60000; // (the server checks the real time too)

  async function send() {
    const body = text.trim();
    if (!body || tooSoon) return;
    setBusy(true);
    setError(null);
    try {
      if (later) {
        await scheduleMessage(conversationId, body, effect, when, bubble);
        onDone({ effect, scheduled: true });
      } else {
        const m = await sendEffectMessage(conversationId, body, effect, bubble);
        onDone({ effect, scheduled: false, id: m.id });
      }
      buzzSuccess();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't send.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible={open} transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.flex1} behavior="padding">
        <Pressable style={styles.backdrop} onPress={onClose}>
          {open ? (
            <Animated.View entering={SlideInDown.duration(240)} style={[styles.sheet, { paddingBottom: spacing.lg + bottomSpace }]}>
              <Pressable style={styles.gap}>
                <Text style={styles.title}>Special message</Text>
                <TextInput
                  value={text}
                  onChangeText={setText}
                  placeholder="Write your message"
                  placeholderTextColor={colors.textMuted}
                  multiline
                  maxLength={1000}
                  style={[styles.input, noFocusRing]}
                />

                {/* bubble style: how the message itself looks, for good */}
                <Text style={styles.label}>Bubble</Text>
                <View style={styles.row}>
                  <Chip on={bubble === null} onPress={() => setBubble(null)} text="Plain" />
                  {BUBBLE_STYLES.map((b) => (
                    <Chip key={b.id} on={bubble === b.id} onPress={() => setBubble(b.id)} text={`${b.emoji} ${b.label}`} />
                  ))}
                </View>

                {/* effect: plays once over the whole chat */}
                <Text style={styles.label}>Screen effect</Text>
                <View style={styles.row}>
                  <Chip on={effect === null} onPress={() => setEffect(null)} text="None" />
                  {MESSAGE_EFFECTS.map((e) => (
                    <Chip key={e.id} on={effect === e.id} onPress={() => setEffect(e.id)} text={`${e.emoji} ${e.label}`} />
                  ))}
                </View>

                {/* when */}
                <View style={styles.row}>
                  <Chip on={!later} onPress={() => setLater(false)} text="Send now" icon="send" />
                  <Chip on={later} onPress={() => setLater(true)} text="Schedule" icon="clock-outline" />
                </View>
                {later ? (
                  <Animated.View entering={FadeIn.duration(200)} style={styles.gap}>
                    <Slide>
                      {days.map((d, i) => (
                        <Chip key={i} on={day === i} onPress={() => setDay(i)} text={dayLabel(d, i)} />
                      ))}
                    </Slide>
                    <Slide>
                      {/* starts at the next hour, so the picked one is in view */}
                      {Array.from({ length: 24 }, (_, i) => (firstHour + i) % 24).map((h) => (
                        <Chip key={h} on={hour === h} onPress={() => setHour(h)} text={hourLabel(h)} />
                      ))}
                    </Slide>
                    <View style={styles.row}>
                      {MINUTES.map((m) => (
                        <Chip key={m} on={minute === m} onPress={() => setMinute(m)} text={`:${String(m).padStart(2, "0")}`} />
                      ))}
                    </View>
                    <Text style={[styles.hint, tooSoon && styles.error]}>
                      {tooSoon
                        ? "That time has passed. Pick a later one."
                        : `Sends ${formatDay(when.toISOString())} at ${formatClock(when.toISOString())}. Only you see it until then.`}
                    </Text>
                  </Animated.View>
                ) : null}

                {error ? <Text style={styles.error}>{error}</Text> : null}
                <Pressable
                  style={[styles.send, (!text.trim() || tooSoon) && styles.sendOff]}
                  onPress={send}
                  disabled={busy || !text.trim() || tooSoon}
                >
                  {busy ? (
                    <ActivityIndicator color={colors.onAccent} />
                  ) : (
                    <Text style={styles.sendText}>{later ? "Schedule" : "Send"}</Text>
                  )}
                </Pressable>
              </Pressable>
            </Animated.View>
          ) : null}
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// Above the message box: "🕒 2 scheduled" (yours only); tap to see or cancel.
export function ScheduledBar({
  conversationId,
  version,
  look,
}: {
  conversationId: string;
  version: number;
  look?: { fg: string; muted: string; accent: string } | null;
}) {
  const [items, setItems] = useState<ScheduledMessage[]>([]);
  const [open, setOpen] = useState(false);
  const load = useCallback(() => {
    fetchScheduledMessages(conversationId)
      .then(setItems)
      .catch(() => setItems([]));
  }, [conversationId]);
  useEffect(() => {
    load();
    const t = setInterval(load, 30000); // sent ones drop off
    return () => clearInterval(t);
  }, [load, version]);

  if (!items.length) return null;
  const failed = items.filter((i) => i.status === "failed").length;
  return (
    <Animated.View entering={ZoomIn.duration(200)}>
      <Pressable onPress={() => setOpen((v) => !v)} style={styles.bar} accessibilityLabel="Scheduled messages">
        <MaterialCommunityIcons name="clock-outline" size={15} color={look?.accent ?? colors.accent} />
        <Text style={[styles.barText, look && { color: look.fg }]}>
          {items.length - failed > 0 ? `${items.length - failed} scheduled` : ""}
          {failed ? `${items.length - failed > 0 ? " · " : ""}${failed} couldn't send` : ""}
        </Text>
        <MaterialCommunityIcons name={open ? "chevron-down" : "chevron-up"} size={16} color={look?.muted ?? colors.textMuted} />
      </Pressable>
      {open
        ? items.map((s) => (
            <Animated.View key={s.id} entering={FadeIn} exiting={FadeOut} layout={LinearTransition} style={styles.item}>
              <View style={styles.flex1}>
                <Text style={[styles.itemText, look && { color: look.fg }]} numberOfLines={2}>
                  {s.kind === "gift" ? "🎁 " : s.effect ? `${MESSAGE_EFFECTS.find((e) => e.id === s.effect)?.emoji ?? ""} ` : ""}
                  {s.body}
                </Text>
                <Text style={[styles.hint, s.status === "failed" && styles.error]}>
                  {s.status === "failed"
                    ? `Couldn't send: ${s.error ?? "try again"}`
                    : `${formatDay(s.send_at)} · ${formatClock(s.send_at)}`}
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  setItems((l) => l.filter((x) => x.id !== s.id));
                  cancelScheduledMessage(s.id).catch(load);
                }}
                hitSlop={8}
                accessibilityLabel={s.status === "failed" ? "Remove" : "Cancel scheduled message"}
              >
                <MaterialCommunityIcons name="close-circle-outline" size={20} color={colors.textMuted} />
              </Pressable>
            </Animated.View>
          ))
        : null}
    </Animated.View>
  );
}

function Chip({ on, onPress, text, icon }: { on: boolean; onPress: () => void; text: string; icon?: "send" | "clock-outline" }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, on && styles.chipOn]}>
      {icon ? <MaterialCommunityIcons name={icon} size={14} color={on ? colors.onAccent : colors.text} /> : null}
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{text}</Text>
    </Pressable>
  );
}

function Slide({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} style={styles.slide}>
      {children}
    </ScrollView>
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
  input: {
    color: colors.text,
    fontSize: fontSize.md,
    maxHeight: 110,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  label: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  slide: {
    flexGrow: 0,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    borderColor: colors.border,
    borderWidth: 1,
  },
  chipOn: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  chipText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "700",
  },
  chipTextOn: {
    color: colors.onAccent,
    fontWeight: "900",
  },
  hint: {
    color: colors.textMuted,
    fontSize: 12,
  },
  error: {
    color: colors.danger,
    fontSize: 12,
  },
  send: {
    marginTop: spacing.xs,
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: spacing.md,
    alignItems: "center",
  },
  sendOff: {
    opacity: 0.4,
  },
  sendText: {
    color: colors.onAccent,
    fontWeight: "900",
    fontSize: fontSize.md,
  },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    paddingVertical: 3,
    paddingHorizontal: 4,
  },
  barText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: "800",
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  itemText: {
    color: colors.text,
    fontSize: fontSize.sm,
  },
});
