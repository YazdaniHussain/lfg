import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
} from "react-native";
import Animated, { Easing, FadeIn, LinearTransition, SlideInDown, useAnimatedStyle, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors, fontSize, noFocusRing, radius, spacing } from "@/constants/theme";
import { createPoll, fetchPoll, useLivePoll, votePoll, type Poll } from "@/lib/groups";
import { tapLight } from "@/lib/haptics";

// A poll in a chat: tap an option to vote (tap again to take it back; polls
// with several answers let you tick more). Bars and counts update live, and
// "Votes" shows who picked what.
export function PollCard({ pollId }: { pollId: string }) {
  const [poll, setPoll] = useState<Poll | null | undefined>(undefined);
  const [showWho, setShowWho] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    fetchPoll(pollId)
      .then(setPoll)
      .catch(() => setPoll(null));
  }, [pollId]);
  useEffect(load, [load]);
  useLivePoll(pollId, load);

  if (poll === undefined) return <ActivityIndicator color={colors.accent} style={styles.card} />;
  if (!poll) return <Text style={styles.muted}>This poll isn&apos;t available.</Text>;

  const mine = poll.options.map((o, i) => (o.mine ? i : -1)).filter((i) => i >= 0);
  const most = Math.max(1, ...poll.options.map((o) => o.count ?? 0));
  const tags = [poll.multiple ? "PICK ANY" : null, poll.anonymous ? "HIDDEN VOTES" : null].filter(Boolean).join(" · ");

  async function vote(i: number) {
    if (!poll) return;
    tapLight();
    setError(null);
    const next = poll.multiple ? (mine.includes(i) ? mine.filter((x) => x !== i) : [...mine, i]) : mine.includes(i) ? [] : [i];
    try {
      await votePoll(poll.id, next);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't vote.");
    }
  }

  return (
    <Animated.View layout={LinearTransition.duration(200)} style={styles.card}>
      <Text style={styles.kicker}>📊 POLL{tags ? ` · ${tags}` : ""}</Text>
      <Text style={styles.question}>{poll.question}</Text>
      {poll.options.map((o, i) => (
        <Pressable key={i} onPress={() => vote(i)} style={[styles.option, o.mine && styles.optionMine]}>
          {poll.results_visible ? <Bar share={(o.count ?? 0) / most} mine={o.mine} /> : null}
          <MaterialCommunityIcons
            name={
              o.mine ? (poll.multiple ? "checkbox-marked" : "radiobox-marked") : poll.multiple ? "checkbox-blank-outline" : "radiobox-blank"
            }
            size={20}
            color={o.mine ? colors.accent : colors.textMuted}
          />
          <Text style={styles.optionText}>{o.text}</Text>
          {poll.results_visible ? <Text style={styles.count}>{o.count}</Text> : null}
        </Pressable>
      ))}
      {!poll.results_visible ? (
        <Text style={styles.votes}>Vote to see the results</Text>
      ) : poll.anonymous ? (
        <Text style={styles.votes}>
          {poll.voters} {poll.voters === 1 ? "vote" : "votes"} · names hidden
        </Text>
      ) : (
        <Pressable onPress={() => setShowWho((v) => !v)} hitSlop={6}>
          <Text style={styles.votes}>
            {poll.voters} {poll.voters === 1 ? "vote" : "votes"} · {showWho ? "Hide names" : "See who voted"}
          </Text>
        </Pressable>
      )}
      {showWho && poll.results_visible && !poll.anonymous ? (
        <Animated.View entering={FadeIn.duration(150)} style={styles.who}>
          {poll.options.map((o, i) => (
            <Text key={i} style={styles.whoText}>
              <Text style={styles.whoOption}>{o.text}: </Text>
              {o.who.length ? o.who.join(", ") : "nobody yet"}
            </Text>
          ))}
        </Animated.View>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </Animated.View>
  );
}

// The bar behind an option, sliding to its share of the votes.
function Bar({ share, mine }: { share: number; mine: boolean }) {
  const style = useAnimatedStyle(() => ({
    width: withTiming(`${Math.round(share * 100)}%`, { duration: 400, easing: Easing.out(Easing.cubic) }),
  }));
  return <Animated.View style={[styles.bar, mine && styles.barMine, style]} />;
}

// Make a poll: a question, 2-12 options, one or several answers.
export function PollMaker({
  open,
  conversationId,
  onClose,
  bottomSpace,
}: {
  open: boolean;
  conversationId: string;
  onClose: () => void;
  bottomSpace: number;
}) {
  const insets = useSafeAreaInsets();
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [multiple, setMultiple] = useState(false);
  const [anonymous, setAnonymous] = useState(false);
  const [hideResults, setHideResults] = useState(false);
  const [busy, setBusy] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  // the keyboard opened on an option: bring the box into view
  const showEnd = () => setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 250);
  const [error, setError] = useState<string | null>(null);

  function close() {
    setQuestion("");
    setOptions(["", ""]);
    setMultiple(false);
    setAnonymous(false);
    setHideResults(false);
    setError(null);
    onClose();
  }

  async function send() {
    setBusy(true);
    setError(null);
    try {
      await createPoll(conversationId, { question, options, multiple, anonymous, hideResults });
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't send the poll.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible={open} transparent animationType="none" statusBarTranslucent onRequestClose={close}>
      {/* moves the sheet up with the keyboard so you can see what you type */}
      <KeyboardAvoidingView style={styles.flex1} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <Pressable style={styles.backdrop} onPress={close}>
          <Animated.View
            entering={SlideInDown.duration(240)}
            style={[styles.sheet, { paddingBottom: spacing.lg + Math.max(bottomSpace, insets.bottom) }]}
          >
            <Pressable>
              <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" style={styles.sheetScroll}>
                <Text style={styles.sheetTitle}>New poll</Text>
                <TextInput
                  value={question}
                  onChangeText={setQuestion}
                  placeholder="Ask a question"
                  placeholderTextColor={colors.textMuted}
                  maxLength={200}
                  style={[styles.input, noFocusRing]}
                />
                {options.map((o, i) => (
                  <View key={i} style={styles.optionRow}>
                    <TextInput
                      value={o}
                      onChangeText={(t) => setOptions((list) => list.map((x, j) => (j === i ? t : x)))}
                      placeholder={`Option ${i + 1}`}
                      placeholderTextColor={colors.textMuted}
                      maxLength={100}
                      onFocus={i >= 2 ? showEnd : undefined}
                      style={[styles.input, styles.flex1, noFocusRing]}
                    />
                    {options.length > 2 ? (
                      <Pressable onPress={() => setOptions((list) => list.filter((_, j) => j !== i))} hitSlop={8}>
                        <MaterialCommunityIcons name="close-circle-outline" size={22} color={colors.textMuted} />
                      </Pressable>
                    ) : null}
                  </View>
                ))}
                {options.length < 12 ? (
                  <Pressable
                    onPress={() => {
                      setOptions((list) => [...list, ""]);
                      showEnd();
                    }}
                    style={styles.add}
                  >
                    <MaterialCommunityIcons name="plus" size={18} color={colors.accent} />
                    <Text style={styles.addText}>Add option</Text>
                  </Pressable>
                ) : null}
                <View style={styles.optionRow}>
                  <Text style={[styles.optionText, styles.flex1]}>Allow several answers</Text>
                  <Switch
                    value={multiple}
                    onValueChange={setMultiple}
                    trackColor={{ false: colors.border, true: colors.accent }}
                    thumbColor={colors.text}
                  />
                </View>
                <View style={styles.optionRow}>
                  <Text style={[styles.optionText, styles.flex1]}>Hide who voted</Text>
                  <Switch
                    value={anonymous}
                    onValueChange={setAnonymous}
                    trackColor={{ false: colors.border, true: colors.accent }}
                    thumbColor={colors.text}
                  />
                </View>
                <View style={styles.optionRow}>
                  <Text style={[styles.optionText, styles.flex1]}>Hide results until people vote</Text>
                  <Switch
                    value={hideResults}
                    onValueChange={setHideResults}
                    trackColor={{ false: colors.border, true: colors.accent }}
                    thumbColor={colors.text}
                  />
                </View>
                {error ? <Text style={styles.error}>{error}</Text> : null}
                <Pressable onPress={send} disabled={busy} style={styles.sendButton}>
                  {busy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={styles.sendText}>Send poll</Text>}
                </Pressable>
              </ScrollView>
            </Pressable>
          </Animated.View>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 270,
    gap: 6,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
  },
  kicker: {
    color: colors.accent,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1.5,
  },
  question: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "900",
    marginBottom: 2,
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: 8,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
    borderColor: colors.border,
    borderWidth: 1,
    overflow: "hidden",
  },
  optionMine: {
    borderColor: colors.accent,
  },
  bar: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: colors.border,
    opacity: 0.6,
  },
  barMine: {
    backgroundColor: colors.accentSurface,
    opacity: 1,
  },
  optionText: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
  count: {
    color: colors.textMuted,
    fontWeight: "900",
    fontSize: fontSize.sm,
  },
  votes: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: "800",
    marginTop: 2,
  },
  who: {
    gap: 3,
  },
  whoText: {
    color: colors.textMuted,
    fontSize: 12,
  },
  whoOption: {
    color: colors.text,
    fontWeight: "800",
  },
  muted: {
    color: colors.textMuted,
  },
  error: {
    color: colors.danger,
    fontSize: 12,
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
  sheetScroll: {
    maxHeight: 520,
  },
  sheetTitle: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "900",
    marginBottom: spacing.sm,
  },
  input: {
    color: colors.text,
    fontSize: fontSize.md,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.sm,
  },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  flex1: {
    flex: 1,
  },
  add: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: spacing.sm,
  },
  addText: {
    color: colors.accent,
    fontWeight: "800",
  },
  sendButton: {
    marginTop: spacing.md,
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: spacing.md,
    alignItems: "center",
  },
  sendText: {
    color: colors.onAccent,
    fontWeight: "900",
  },
});
