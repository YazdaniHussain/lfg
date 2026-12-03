import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { Avatar } from "@/components/avatar";
import { PrimaryButton } from "@/components/form/primary-button";
import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, noFocusRing, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { bookingShareLeft, fetchChats, openChatWithPlayer, sendChatMessage, type ChatSummary } from "@/lib/chat";
import { postLink } from "@/lib/feed-posts";
import { buzzSuccess } from "@/lib/haptics";
import { searchPlayers, type PlayerSearchResult } from "@/lib/profiles";

// Share a booking pass (?code=LFG-7Q2K), a tournament (?tournament=id) or a
// post (?post=id&author=@arjun) into LFG chats. A post goes as a message with
// its link; the chat shows a "View post" button under it. A booking for 6 players can go to at most 5 different people
// (you're the 6th); the database checks this too.
export default function ShareScreen() {
  const { code, tournament, post, author } = useLocalSearchParams<{ code?: string; tournament?: string; post?: string; author?: string }>();
  const { profile } = useAuth();
  const [chats, setChats] = useState<ChatSummary[] | null>(null);
  const [left, setLeft] = useState<number | null>(null); // booking: how many more people
  const [players, setPlayers] = useState(0);
  const [picked, setPicked] = useState<Map<string, string>>(new Map()); // key -> label ("chat:<id>" or "user:<username>")
  const [q, setQ] = useState("");
  const [found, setFound] = useState<PlayerSearchResult[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    fetchChats()
      .then((rows) => setChats(rows.filter((c) => !c.is_request && !c.blocked_by_me && !c.blocked_me)))
      .catch(() => setChats([]));
    if (code) {
      bookingShareLeft(code).then((r) => {
        setLeft(r?.left_to_share ?? 0);
        setPlayers(r?.players ?? 0);
      });
    }
  }, [code]);

  useEffect(() => {
    const clean = q.trim().replace(/^@/, "").toLowerCase();
    if (clean.length < 2) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      searchPlayers(clean)
        .then((rows) => {
          if (!cancelled) setFound(rows.filter((r) => r.username !== profile?.username).slice(0, 6));
        })
        .catch(() => {});
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [q, profile?.username]);

  const limit = code ? (left ?? 0) : Infinity;
  const full = picked.size >= limit;

  function toggle(key: string, label: string) {
    setPicked((map) => {
      const next = new Map(map);
      if (next.has(key)) next.delete(key);
      else if (next.size < limit) next.set(key, label);
      return next;
    });
  }

  async function send() {
    setSending(true);
    setError(null);
    try {
      for (const key of picked.keys()) {
        const [kind, value] = key.split(":");
        const chatId = kind === "chat" ? value : await openChatWithPlayer(value);
        if (post)
          await sendChatMessage(chatId, {
            kind: "text",
            body: `📸 ${author ?? "A"} post on LFG
${postLink(post)}`,
          });
        else
          await sendChatMessage(chatId, code ? { kind: "booking", booking_code: code } : { kind: "tournament", tournament_id: tournament });
      }
      buzzSuccess();
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't share.");
    } finally {
      setSending(false);
    }
  }

  if (done) {
    return (
      <View style={styles.centre}>
        <Animated.View entering={FadeIn.duration(300)} style={styles.doneBox}>
          <MaterialCommunityIcons name="check-circle" size={56} color={colors.accent} />
          <Text style={styles.doneTitle}>Shared!</Text>
          <Text style={styles.muted}>
            {code
              ? "Your friends can tap Join with code in the chat."
              : post
                ? "Your friends got the post in their chats."
                : "Your friends got the tournament in their chats."}
          </Text>
          <PrimaryButton title="Done" onPress={() => router.back()} />
        </Animated.View>
      </View>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.info}>
        <MaterialCommunityIcons name={code ? "ticket-confirmation" : post ? "image-multiple" : "trophy"} size={22} color={colors.accent} />
        <Text style={styles.infoText}>
          {code
            ? left === null
              ? "Checking..."
              : left === 0
                ? `This booking is for ${players} players and has already been shared with ${players - 1} people.`
                : `Booking ${code} is for ${players} players: you can share it with ${left} more ${left === 1 ? "person" : "people"}.`
            : post
              ? "Send this post to friends in LFG chats."
              : "Send this tournament to friends in LFG chats."}
        </Text>
      </View>

      <View style={styles.search}>
        <MaterialCommunityIcons name="at" size={18} color={colors.accent} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Find a player by username"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          style={[styles.input, noFocusRing]}
        />
      </View>
      {q.trim().length >= 2
        ? found.map((r) => {
            const key = `user:${r.username}`;
            return (
              <Row
                key={key}
                title={`@${r.username}`}
                avatar={r.avatar_path}
                on={picked.has(key)}
                disabled={full && !picked.has(key)}
                onPress={() => toggle(key, `@${r.username}`)}
              />
            );
          })
        : null}

      <Text style={styles.section}>YOUR CHATS</Text>
      {!chats ? (
        <ActivityIndicator color={colors.accent} />
      ) : chats.length === 0 ? (
        <Text style={styles.muted}>No chats yet. Find a friend above.</Text>
      ) : (
        chats.map((c) => {
          const key = `chat:${c.id}`;
          return (
            <Row
              key={key}
              title={c.title}
              avatar={c.avatar_path}
              on={picked.has(key)}
              disabled={full && !picked.has(key)}
              onPress={() => toggle(key, c.title)}
            />
          );
        })
      )}

      {error ? <Text style={styles.error}>{error}</Text> : null}
      <PrimaryButton
        title={picked.size ? `Send to ${picked.size} ${picked.size === 1 ? "person" : "people"}` : "Pick who to send it to"}
        onPress={send}
        loading={sending}
        disabled={picked.size === 0}
      />
    </ScrollView>
  );
}

function Row({
  title,
  avatar,
  on,
  disabled,
  onPress,
}: {
  title: string;
  avatar: string | null;
  on: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <PressableScale style={[styles.row, on && styles.rowOn, disabled && styles.rowOff]} onPress={onPress} disabled={disabled}>
      <Avatar path={avatar} name={title.replace(/^@/, "")} size={38} />
      <Text style={styles.rowTitle} numberOfLines={1}>
        {title}
      </Text>
      <MaterialCommunityIcons
        name={on ? "checkbox-marked-circle" : "checkbox-blank-circle-outline"}
        size={22}
        color={on ? colors.accent : colors.textMuted}
      />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.sm,
    paddingBottom: spacing.xxl * 2,
  },
  centre: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  doneBox: {
    alignItems: "center",
    gap: spacing.md,
    alignSelf: "stretch",
  },
  doneTitle: {
    color: colors.text,
    fontSize: fontSize.xxl,
    fontWeight: "900",
  },
  info: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.accentSurface,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  infoText: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
  },
  input: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.md,
    paddingVertical: spacing.sm,
  },
  section: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "800",
    letterSpacing: 1,
    marginTop: spacing.md,
  },
  muted: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    textAlign: "center",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.sm,
    borderRadius: radius.md,
    borderColor: colors.border,
    borderWidth: 1,
  },
  rowOn: {
    borderColor: colors.accent,
    backgroundColor: colors.accentSurface,
  },
  rowOff: {
    opacity: 0.4,
  },
  rowTitle: {
    flex: 1,
    color: colors.text,
    fontWeight: "700",
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.sm,
    textAlign: "center",
  },
});
