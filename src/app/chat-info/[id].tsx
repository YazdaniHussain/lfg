import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import type { ComponentProps, ReactNode } from "react";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, { FadeIn, FadeInDown, ZoomIn } from "react-native-reanimated";

import { Avatar } from "@/components/avatar";
import { BackgroundPicker } from "@/components/chat/background-picker";
import { bgLabel, ChatBackground } from "@/components/chat/chat-backgrounds";
import { ChatLockGate } from "@/components/chat/chat-lock";
import { ChatOptions } from "@/components/chat/chat-options";
import { GroupInfo } from "@/components/chat/group-info";
import { useMediaUrl } from "@/components/chat/media";
import { SharedMedia } from "@/components/chat/shared-media";
import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, noFocusRing, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import {
  chatSearchRequests,
  fetchChatHeader,
  fetchChatMedia,
  setChatArchived,
  setChatBackground,
  setChatDisappearing,
  setChatFavorite,
  setChatHidden,
  setChatLocked,
  setChatMuted,
  setChatNickname,
  setChatPinned,
  setChatReadReceipts,
  unlockedChats,
  uploadChatMedia,
  useChat,
  useLiveConversation,
  type ChatHeader,
  type ChatMessage,
} from "@/lib/chat";
import { shrinkPhoto } from "@/lib/chat-media-prep";
import { exportChat } from "@/lib/export-chat";
import { buzzSuccess } from "@/lib/haptics";
import { ReportSheet } from "@/components/report-sheet";

type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];

// Tap the name at the top of a chat: who they are, View profile, Search,
// Hide, nicknames, the chat background and everything shared in the chat.
export default function ChatInfoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const me = session?.user.id ?? "";
  const { refreshBadge } = useChat();
  const [reportingUser, setReportingUser] = useState(false);
  const [header, setHeader] = useState<ChatHeader | null | undefined>(undefined);
  const [media, setMedia] = useState<ChatMessage[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bgPhoto = useMediaUrl(header?.bg_path ?? null);
  const [now] = useState(() => Date.now());
  const [unlocked, setUnlocked] = useState(() => unlockedChats.has(id));

  const load = useCallback(() => {
    fetchChatHeader(id)
      .then(setHeader)
      .catch(() => setHeader(null));
  }, [id]);
  useEffect(() => {
    load();
    fetchChatMedia(id)
      .then(setMedia)
      .catch(() => setMedia([]));
  }, [id, load]);
  useLiveConversation(id, load); // the other person changed a nickname or the background

  // Run a change, show errors, reload.
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      buzzSuccess();
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  async function pickPhoto() {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1 });
    if (result.canceled) return;
    run(async () => {
      const photo = await shrinkPhoto(result.assets[0].uri);
      const path = await uploadChatMedia(id, me, photo.uri, "image/jpeg");
      await setChatBackground(id, { path });
    });
  }

  if (header === undefined) return <ActivityIndicator color={colors.accent} style={styles.loading} />;
  if (!header) return <Text style={styles.error}>This chat isn&apos;t available.</Text>;

  // Locked chat: the PIN first (its shared photos and files are here too).
  if (header.locked && !unlocked) {
    return (
      <View style={styles.screen}>
        <ChatLockGate
          title={header.title}
          onUnlocked={() => {
            unlockedChats.add(id);
            setUnlocked(true);
          }}
        />
      </View>
    );
  }

  const isPlayer = header.other_kind === "player";
  const handle = header.other_username ? `@${header.other_username}` : null;
  // Under the big title: @username, and their real name if a nickname is shown.
  const sub = header.is_group
    ? `Group · ${header.member_count} members`
    : [header.other_nickname ? header.other_name : null, handle ?? (header.turf_name ? `Turf owner · ${header.turf_name}` : "Turf owner")]
        .filter(Boolean)
        .join(" · ");

  const viewProfile = () => {
    if (isPlayer && header.other_username) router.push({ pathname: "/u/[username]", params: { username: header.other_username } });
    else if (!isPlayer && header.other_id) router.push({ pathname: "/owner/[id]", params: { id: header.other_id } });
  };

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        {/* Who: avatar over a mini preview of the chat background */}
        <View style={styles.hero}>
          <ChatBackground bgKey={header.bg_key} photoUrl={bgPhoto} />
          <Animated.View entering={ZoomIn.duration(320)}>
            <Avatar path={header.avatar_path} name={header.title.replace(/^@/, "")} size={92} />
          </Animated.View>
          <Animated.Text entering={FadeInDown.delay(80).duration(260)} style={styles.title} numberOfLines={1}>
            {header.title}
          </Animated.Text>
          <Animated.Text entering={FadeInDown.delay(140).duration(260)} style={styles.sub} numberOfLines={1}>
            {sub}
          </Animated.Text>
          {header.hidden ? (
            <View style={styles.hiddenTag}>
              <MaterialCommunityIcons name="eye-off-outline" size={13} color={colors.textMuted} />
              <Text style={styles.hiddenTagText}>Hidden from your Chats list</Text>
            </View>
          ) : null}
        </View>

        {/* Quick actions */}
        <View style={styles.actions}>
          {header.is_group ? null : <Action icon="account-circle-outline" label="Profile" onPress={viewProfile} delay={0} />}
          {header.is_group || header.other_id ? (
            <Action icon="flag-outline" label="Report" delay={0} onPress={() => setReportingUser(true)} />
          ) : null}
          <Action icon="export-variant" label="Export" delay={0} onPress={() => run(() => exportChat(id, header.title, me))} />
          <Action
            icon="magnify"
            label="Search"
            delay={1}
            onPress={() => {
              chatSearchRequests.add(id);
              router.back();
            }}
          />
          <Action
            icon={header.hidden ? "eye-outline" : "eye-off-outline"}
            label={header.hidden ? "Unhide" : "Hide chat"}
            delay={2}
            onPress={() =>
              run(async () => {
                await setChatHidden(id, !header.hidden);
                refreshBadge();
              })
            }
          />
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        {/* Just-for-me settings (+ shared disappearing messages) */}
        <Section title="This chat" delay={0}>
          <ChatOptions
            header={header}
            busy={busy}
            now={now}
            onMute={(until) =>
              run(async () => {
                await setChatMuted(id, until);
                refreshBadge();
              })
            }
            onPin={(on) => run(() => setChatPinned(id, on))}
            onFavorite={(on) => run(() => setChatFavorite(id, on))}
            onArchive={(on) =>
              run(async () => {
                await setChatArchived(id, on);
                refreshBadge();
              })
            }
            onLock={(on) => run(() => setChatLocked(id, on))}
            onReceipts={(on) => run(() => setChatReadReceipts(id, on))}
            onDisappear={(seconds) => run(() => setChatDisappearing(id, seconds))}
          />
        </Section>

        {header.is_group ? (
          <Section title="Group" delay={1}>
            <GroupInfo conversationId={id} header={header} me={me} onChanged={load} />
          </Section>
        ) : null}

        {/* Nicknames (both people see them; two-person chats only) */}
        {header.is_group ? null : (
          <Section title="Nicknames" delay={1}>
            <NicknameRow
              label={`For ${header.other_name ?? handle ?? "them"}`}
              value={header.other_nickname}
              busy={busy}
              onSave={(nick) => run(() => setChatNickname(id, false, nick))}
            />
            <NicknameRow
              label="For you"
              value={header.my_nickname}
              busy={busy}
              onSave={(nick) => run(() => setChatNickname(id, true, nick))}
            />
            <Text style={styles.hint}>Nicknames show in this chat for both of you.</Text>
          </Section>
        )}

        <Section
          title={header.bg_key ? `Background · ${bgLabel(header.bg_key)}` : header.bg_path ? "Background · Photo" : "Background"}
          delay={2}
        >
          <BackgroundPicker
            current={header.bg_key}
            hasPhoto={!!header.bg_path}
            busy={busy}
            onPick={(key) => run(() => setChatBackground(id, { key, label: bgLabel(key) }))}
            onPhoto={pickPhoto}
            onRemove={() => run(() => setChatBackground(id, null))}
          />
        </Section>

        <Section title="Shared in this chat" delay={3}>
          {media ? <SharedMedia items={media} /> : <ActivityIndicator color={colors.accent} />}
        </Section>
      </ScrollView>
      {reportingUser ? (
        <ReportSheet
          kind={header.is_group ? "group" : "profile"}
          targetId={header.is_group ? id : (header.other_id ?? "")}
          onClose={() => setReportingUser(false)}
        />
      ) : null}
    </View>
  );
}

function Action({ icon, label, onPress, delay }: { icon: IconName; label: string; onPress: () => void; delay: number }) {
  return (
    <Animated.View entering={FadeInDown.delay(180 + delay * 60).duration(260)} style={styles.actionWrap}>
      <PressableScale onPress={onPress} style={styles.action}>
        <MaterialCommunityIcons name={icon} size={24} color={colors.accent} />
        <Text style={styles.actionText}>{label}</Text>
      </PressableScale>
    </Animated.View>
  );
}

function Section({ title, delay, children }: { title: string; delay: number; children: ReactNode }) {
  return (
    <Animated.View entering={FadeInDown.delay(260 + delay * 70).duration(280)} style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </Animated.View>
  );
}

// One nickname: shows it, tap Edit to change (empty = remove).
function NicknameRow({
  label,
  value,
  busy,
  onSave,
}: {
  label: string;
  value: string | null;
  busy: boolean;
  onSave: (nick: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(value ?? "");
  return (
    <View style={styles.nickRow}>
      <View style={styles.flex1}>
        <Text style={styles.nickLabel}>{label}</Text>
        {editing ? (
          <Animated.View entering={FadeIn.duration(150)}>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="Nickname (empty = remove)"
              placeholderTextColor={colors.textMuted}
              maxLength={30}
              autoFocus
              style={[styles.input, noFocusRing]}
            />
          </Animated.View>
        ) : (
          <Text style={[styles.nickValue, !value && styles.nickEmpty]}>{value ?? "No nickname"}</Text>
        )}
      </View>
      <PressableScale
        disabled={busy}
        style={[styles.nickButton, editing && styles.nickButtonOn]}
        onPress={() => {
          if (editing) {
            if (text.trim() !== (value ?? "")) onSave(text);
            setEditing(false);
          } else {
            setText(value ?? "");
            setEditing(true);
          }
        }}
      >
        <Text style={[styles.nickButtonText, editing && styles.nickButtonTextOn]}>{editing ? "Save" : value ? "Edit" : "Add"}</Text>
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  loading: {
    marginTop: spacing.xl,
  },
  content: {
    paddingBottom: spacing.xl * 2,
    gap: spacing.md,
  },
  hero: {
    alignItems: "center",
    gap: 4,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.lg,
    overflow: "hidden",
  },
  title: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "900",
    marginTop: spacing.sm,
  },
  sub: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
  hiddenTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: spacing.xs,
    paddingVertical: 3,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
  },
  hiddenTagText: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "700",
  },
  actions: {
    flexDirection: "row",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  actionWrap: {
    flex: 1,
  },
  action: {
    alignItems: "center",
    gap: 4,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
  },
  actionText: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: "800",
  },
  section: {
    marginHorizontal: spacing.lg,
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
  nickRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  flex1: {
    flex: 1,
    gap: 2,
  },
  nickLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "800",
  },
  nickValue: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  nickEmpty: {
    color: colors.textMuted,
    fontWeight: "600",
  },
  input: {
    color: colors.text,
    fontSize: fontSize.md,
    borderBottomColor: colors.accent,
    borderBottomWidth: 1.5,
    paddingVertical: 4,
  },
  nickButton: {
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderColor: colors.accent,
    borderWidth: 1.5,
  },
  nickButtonOn: {
    backgroundColor: colors.accent,
  },
  nickButtonText: {
    color: colors.accent,
    fontWeight: "800",
    fontSize: fontSize.sm,
  },
  nickButtonTextOn: {
    color: colors.onAccent,
  },
  hint: {
    color: colors.textMuted,
    fontSize: 11,
  },
  error: {
    color: colors.danger,
    paddingHorizontal: spacing.lg,
    textAlign: "center",
  },
});
