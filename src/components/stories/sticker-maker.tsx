import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, { FadeIn, FadeInDown, SlideInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { STICKER_PICKS } from "@/components/stories/story-stickers";
import { noFocusRing, radius, spacing } from "@/constants/theme";
import { searchPlayers, type PlayerSearchResult } from "@/lib/profiles";
import { newId, type StickerItem, type StickerKind } from "@/lib/story-layout";
import { safeLink } from "@/lib/story-stickers";
import { supabase } from "@/lib/supabase";

const EMOJIS = [
  "🔥",
  "⚽",
  "🏏",
  "🏸",
  "🏀",
  "🎾",
  "🏐",
  "🏑",
  "🏆",
  "💪",
  "😍",
  "😂",
  "🥳",
  "😤",
  "🫡",
  "💯",
  "⚡",
  "🎯",
  "👀",
  "🙌",
  "❤️",
  "🤝",
  "🥇",
  "😎",
];
const SLIDER_EMOJIS = ["😍", "🔥", "😂", "💪", "⚽", "🏆", "😤", "🥳"];
const FIRST_PROMPT: Partial<Record<StickerKind, string>> = {
  countdown: "Match day",
  slider: "How hyped are you?",
  poll: "Who wins?",
  question: "Ask me anything",
};
const dayChip = (midnight: Date, i: number) =>
  i === 0
    ? "Today"
    : i === 1
      ? "Tomorrow"
      : new Date(midnight.getTime() + i * 86400000).toLocaleDateString("en-IN", { weekday: "short", day: "numeric" });
const hourLabel = (h: number) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "AM" : "PM"}`;

// Add a sticker (pick one from the grid, then fill it in), or change one
// already on the story (opens straight on its form). Render it only while open.
export function StickerMaker({
  editing,
  onClose,
  onDone,
  onMusic,
}: {
  onMusic: () => void; // Music has its own picker
  editing: StickerItem | null;
  onClose: () => void;
  onDone: (item: StickerItem) => void;
}) {
  const insets = useSafeAreaInsets();
  const [kind, setKind] = useState<StickerKind | null>(editing?.kind ?? null);
  const [text, setText] = useState(editing?.text ?? "");
  const [emoji, setEmoji] = useState(editing?.emoji ?? "😍");
  const [options, setOptions] = useState<string[]>(editing?.options ?? ["", ""]);
  const [turfId, setTurfId] = useState<string | undefined>(editing?.turfId);
  const [midnight] = useState(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  });
  const startUntil = editing?.until ? new Date(editing.until) : null;
  const [day, setDay] = useState(startUntil ? Math.max(0, Math.round((startUntil.getTime() - midnight.getTime()) / 86400000 - 0.49)) : 1);
  const [hour, setHour] = useState(startUntil ? startUntil.getHours() : 18);
  const [minute, setMinute] = useState(startUntil ? startUntil.getMinutes() - (startUntil.getMinutes() % 15) : 0);
  const [error, setError] = useState<string | null>(null);

  // pick a kind: start with a friendly prompt
  function choose(k: StickerKind) {
    if (k === "music") return onMusic();
    setKind(k);
    setText(FIRST_PROMPT[k] ?? (k === "emoji" ? "🔥" : ""));
    setError(null);
  }

  function done() {
    if (!kind) return;
    const clean = text.trim();
    let item: StickerItem = {
      id: editing?.id ?? newId(),
      type: "sticker",
      kind,
      text: clean,
      tone: editing?.tone ?? "light",
      x: editing?.x ?? 0.5,
      y: editing?.y ?? 0.42,
      scale: editing?.scale ?? 1,
      rot: editing?.rot ?? 0,
    };
    if (kind === "mention") {
      const u = clean.replace(/^@/, "").toLowerCase();
      if (!/^[a-z0-9_]{3,20}$/.test(u)) return setError("Type their @username (3-20 letters, numbers or _).");
      item = { ...item, text: u };
    } else if (kind === "hashtag") {
      const tag = clean.replace(/^#/, "").replace(/\s+/g, "");
      if (!/^[A-Za-z0-9_]{1,30}$/.test(tag)) return setError("A hashtag: letters, numbers or _ (no spaces).");
      item = { ...item, text: tag };
    } else if (kind === "link") {
      if (!safeLink(clean)) return setError("Paste a full web link starting with https://");
    } else if (kind === "location") {
      if (!turfId || !clean) return setError("Pick a turf.");
      item = { ...item, turfId };
    } else if (kind === "countdown") {
      const until = new Date(midnight.getTime() + day * 86400000 + hour * 3600000 + minute * 60000);
      if (until.getTime() < Date.now() + 60000) return setError("Pick a time in the future.");
      if (!clean) return setError("Give it a title.");
      item = { ...item, until: until.toISOString() };
    } else if (kind === "slider") {
      if (!clean) return setError("Write a question for the slider.");
      item = { ...item, emoji };
    } else if (kind === "poll") {
      const opts = options.map((o) => o.trim()).filter(Boolean);
      if (!clean) return setError("Write the poll's question.");
      if (opts.length < 2) return setError("Give at least 2 options.");
      item = { ...item, options: opts.slice(0, 4) };
    } else if (kind === "question") {
      if (!clean) return setError("Write your question.");
    } else if (kind === "emoji") {
      if (!clean) return setError("Pick an emoji.");
    }
    onDone(item);
  }

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.flex1} behavior="padding">
        <Pressable style={styles.backdrop} onPress={onClose}>
          <Animated.View entering={SlideInDown.duration(220)} style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
            <Pressable style={styles.gap}>
              {!kind ? (
                <>
                  <Text style={styles.title}>Stickers</Text>
                  <View style={styles.grid}>
                    {STICKER_PICKS.map((p, i) => (
                      <Animated.View key={p.kind} entering={FadeInDown.delay(i * 25).duration(200)} style={styles.cell}>
                        <Pressable style={styles.pick} onPress={() => choose(p.kind)}>
                          <MaterialCommunityIcons name={p.icon} size={24} color="#C6FF00" />
                          <Text style={styles.pickText}>{p.label}</Text>
                        </Pressable>
                      </Animated.View>
                    ))}
                  </View>
                </>
              ) : (
                <Animated.View entering={FadeIn.duration(180)} style={styles.gap}>
                  <View style={styles.head}>
                    {!editing ? (
                      <Pressable onPress={() => setKind(null)} hitSlop={8} accessibilityLabel="Back to stickers">
                        <MaterialCommunityIcons name="chevron-left" size={26} color="#FFFFFF" />
                      </Pressable>
                    ) : null}
                    <Text style={styles.title}>{STICKER_PICKS.find((p) => p.kind === kind)?.label}</Text>
                  </View>
                  <Form
                    kind={kind}
                    text={text}
                    setText={setText}
                    emoji={emoji}
                    setEmoji={setEmoji}
                    options={options}
                    setOptions={setOptions}
                    setTurfId={setTurfId}
                    midnight={midnight}
                    day={day}
                    setDay={setDay}
                    hour={hour}
                    setHour={setHour}
                    minute={minute}
                    setMinute={setMinute}
                  />
                  {error ? <Text style={styles.error}>{error}</Text> : null}
                  <Pressable style={styles.done} onPress={done}>
                    <Text style={styles.doneText}>{editing ? "Save" : "Add to story"}</Text>
                  </Pressable>
                </Animated.View>
              )}
            </Pressable>
          </Animated.View>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Form(p: {
  kind: StickerKind;
  text: string;
  setText: (t: string) => void;
  emoji: string;
  setEmoji: (e: string) => void;
  options: string[];
  setOptions: (o: string[]) => void;
  setTurfId: (id: string) => void;
  midnight: Date;
  day: number;
  setDay: (d: number) => void;
  hour: number;
  setHour: (h: number) => void;
  minute: number;
  setMinute: (m: number) => void;
}) {
  const input = (placeholder: string, opts: { autoCapitalize?: "none" } = {}) => (
    <TextInput
      value={p.text}
      onChangeText={p.setText}
      placeholder={placeholder}
      placeholderTextColor="rgba(255,255,255,0.45)"
      maxLength={p.kind === "link" ? 300 : 80}
      autoCapitalize={opts.autoCapitalize}
      autoCorrect={false}
      style={[styles.input, noFocusRing]}
    />
  );
  switch (p.kind) {
    case "mention":
      return <MentionForm text={p.text} setText={p.setText} />;
    case "hashtag":
      return input("#sundayfootball", { autoCapitalize: "none" });
    case "link":
      return (
        <>
          {input("https://...", { autoCapitalize: "none" })}
          <Text style={styles.hint}>Only https:// links. Viewers see the site name and are asked before it opens.</Text>
        </>
      );
    case "location":
      return <TurfSearch text={p.text} setText={p.setText} setTurfId={p.setTurfId} />;
    case "emoji":
      return (
        <View style={styles.wrap}>
          {EMOJIS.map((e) => (
            <Pressable key={e} onPress={() => p.setText(e)} style={[styles.emojiCell, p.text === e && styles.on]}>
              <Text style={styles.emoji}>{e}</Text>
            </Pressable>
          ))}
        </View>
      );
    case "countdown":
      return (
        <>
          {input("What's it for?")}
          <Chips items={Array.from({ length: 14 }, (_, i) => i)} on={p.day} label={(i) => dayChip(p.midnight, i)} pick={p.setDay} />
          <Chips items={Array.from({ length: 24 }, (_, h) => h)} on={p.hour} label={hourLabel} pick={p.setHour} />
          <Chips items={[0, 15, 30, 45]} on={p.minute} label={(m) => `:${String(m).padStart(2, "0")}`} pick={p.setMinute} />
        </>
      );
    case "slider":
      return (
        <>
          {input("How hyped are you?")}
          <View style={styles.wrap}>
            {SLIDER_EMOJIS.map((e) => (
              <Pressable key={e} onPress={() => p.setEmoji(e)} style={[styles.emojiCell, p.emoji === e && styles.on]}>
                <Text style={styles.emoji}>{e}</Text>
              </Pressable>
            ))}
          </View>
        </>
      );
    case "poll":
      return (
        <>
          {input("Ask a question")}
          {p.options.map((o, i) => (
            <View key={i} style={styles.optionRow}>
              <TextInput
                value={o}
                onChangeText={(t) => p.setOptions(p.options.map((x, j) => (j === i ? t : x)))}
                placeholder={`Option ${i + 1}`}
                placeholderTextColor="rgba(255,255,255,0.45)"
                maxLength={30}
                style={[styles.input, styles.flex1, noFocusRing]}
              />
              {p.options.length > 2 ? (
                <Pressable onPress={() => p.setOptions(p.options.filter((_, j) => j !== i))} hitSlop={8} accessibilityLabel="Remove option">
                  <MaterialCommunityIcons name="close-circle" size={20} color="rgba(255,255,255,0.5)" />
                </Pressable>
              ) : null}
            </View>
          ))}
          {p.options.length < 4 ? (
            <Pressable onPress={() => p.setOptions([...p.options, ""])}>
              <Text style={styles.link}>+ Add an option</Text>
            </Pressable>
          ) : null}
        </>
      );
    case "question":
      return (
        <>
          {input("Ask me anything")}
          <Text style={styles.hint}>Viewers type an answer; only you see the answers.</Text>
        </>
      );
  }
}

// @username with suggestions from player search.
function MentionForm({ text, setText }: { text: string; setText: (t: string) => void }) {
  const [found, setFound] = useState<PlayerSearchResult[]>([]);
  const q = text.replace(/^@/, "").trim().toLowerCase();
  useEffect(() => {
    if (q.length < 2) return;
    let alive = true;
    const t = setTimeout(() => {
      searchPlayers(q)
        .then((r) => alive && setFound(r.slice(0, 5)))
        .catch(() => undefined);
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q]);
  return (
    <>
      <TextInput
        value={text}
        onChangeText={setText}
        placeholder="@username"
        placeholderTextColor="rgba(255,255,255,0.45)"
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={21}
        style={[styles.input, noFocusRing]}
      />
      <View style={styles.wrap}>
        {q.length >= 2
          ? found.map((f) => (
              <Pressable key={f.username} onPress={() => setText(f.username)} style={[styles.chip, f.username === q && styles.on]}>
                <Text style={styles.chipText}>@{f.username}</Text>
              </Pressable>
            ))
          : null}
      </View>
      <Text style={styles.hint}>They&apos;re told, if they&apos;re allowed to see this story.</Text>
    </>
  );
}

// Pick a turf for the location sticker.
function TurfSearch({ text, setText, setTurfId }: { text: string; setText: (t: string) => void; setTurfId: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    let alive = true;
    const t = setTimeout(() => {
      let query = supabase.from("turfs").select("id, name").eq("status", "active").order("name").limit(8);
      const clean = q.trim().replace(/[%_,()]/g, "");
      if (clean) query = query.ilike("name", `%${clean}%`);
      query.then(({ data }) => alive && setRows((data ?? []) as { id: string; name: string }[]));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q]);
  return (
    <>
      <TextInput
        value={q}
        onChangeText={setQ}
        placeholder="Search turfs"
        placeholderTextColor="rgba(255,255,255,0.45)"
        style={[styles.input, noFocusRing]}
      />
      <View style={styles.wrap}>
        {rows.map((r) => (
          <Pressable
            key={r.id}
            onPress={() => {
              setText(r.name);
              setTurfId(r.id);
            }}
            style={[styles.chip, text === r.name && styles.on]}
          >
            <Text style={styles.chipText}>📍 {r.name}</Text>
          </Pressable>
        ))}
      </View>
    </>
  );
}

function Chips<T extends number>({ items, on, label, pick }: { items: T[]; on: T; label: (v: T) => string; pick: (v: T) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} style={styles.slide}>
      {items.map((v) => (
        <Pressable key={v} onPress={() => pick(v)} style={[styles.chip, on === v && styles.on]}>
          <Text style={styles.chipText}>{label(v)}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex1: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: "#16161A",
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
  },
  gap: {
    gap: spacing.sm,
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  title: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "900",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    rowGap: spacing.sm,
  },
  cell: {
    width: "33.33%",
    paddingHorizontal: 4,
  },
  pick: {
    alignItems: "center",
    gap: 6,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
  },
  pickText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },
  input: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
    backgroundColor: "rgba(255,255,255,0.08)",
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  hint: {
    color: "rgba(255,255,255,0.55)",
    fontSize: 12,
  },
  error: {
    color: "#FF6B6B",
    fontSize: 13,
    fontWeight: "700",
  },
  wrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  row: {
    gap: 6,
  },
  slide: {
    flexGrow: 0,
  },
  chip: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
  },
  chipText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  on: {
    backgroundColor: "rgba(198,255,0,0.22)",
    borderColor: "#C6FF00",
  },
  emojiCell: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "transparent",
  },
  emoji: {
    fontSize: 26,
  },
  optionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  link: {
    color: "#C6FF00",
    fontWeight: "800",
  },
  done: {
    marginTop: spacing.xs,
    backgroundColor: "#C6FF00",
    borderRadius: radius.pill,
    paddingVertical: spacing.md,
    alignItems: "center",
  },
  doneText: {
    color: "#0B0B0B",
    fontWeight: "900",
  },
});
