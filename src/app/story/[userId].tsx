import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  SlideInDown,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  ZoomIn,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar } from "@/components/avatar";
import { StoryCanvas } from "@/components/stories/story-canvas";
import { CANVAS_RATIO } from "@/lib/story-layout";
import { fontSize, noFocusRing, radius, spacing } from "@/constants/theme";
import { openChatWithPlayer, sendChatMessage } from "@/lib/chat";
import { buzzSuccess, tapLight } from "@/lib/haptics";
import { timeAgo } from "@/lib/notification-types";
import {
  commentStory,
  deleteStory,
  deleteStoryComment,
  fetchStoryComments,
  fetchStoryFeed,
  fetchStoryViewers,
  fetchUserStories,
  likeStory,
  markStoryViewed,
  useStoryUrl,
  type Story,
  type StoryComment,
  type StoryViewer,
} from "@/lib/stories";

const PHOTO_MS = 6000;
const LIME = "#C6FF00";

// Watch one person's stories: progress bars, tap right / left for next /
// back, hold to pause. Others: reply privately, like, comment. Yours: who
// viewed and liked, comments, delete. After the last story, the next person.
export default function StoryScreen() {
  const p = useLocalSearchParams<{ userId: string; name?: string; avatar?: string; next?: string }>();
  const insets = useSafeAreaInsets();
  const [owner, setOwner] = useState({ name: p.name ?? "", avatar: p.avatar || null });
  const [stories, setStories] = useState<Story[] | null>(null);
  const [idx, setIdx] = useState(0);
  const [held, setHeld] = useState(false); // finger down
  const [sheet, setSheet] = useState<null | "comments" | "viewers" | "menu">(null);
  const [typing, setTyping] = useState(false);
  const [reply, setReply] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [ready, setReady] = useState(false); // media loaded
  const isMine = owner.name === "Your story";
  const story = stories?.[idx] ?? null;
  const paused = held || sheet !== null || typing || !ready;

  // Load this person's stories (start at the first one I haven't seen).
  useEffect(() => {
    fetchUserStories(p.userId)
      .then((list) => {
        setStories(list);
        const firstNew = list.findIndex((s) => !s.seen);
        setIdx(firstNew > 0 ? firstNew : 0);
        if (!list.length) router.back();
      })
      .catch(() => router.back());
    if (!p.name) {
      fetchStoryFeed().then((feed) => {
        const row = feed.find((f) => f.user_id === p.userId);
        if (row) setOwner({ name: row.is_me ? "Your story" : row.name, avatar: row.avatar_path });
      });
    }
  }, [p.userId, p.name]);

  // The next person's stories, or close.
  const finish = useCallback(() => {
    const next = (p.next ?? "").split(",").filter(Boolean);
    if (next.length) router.replace({ pathname: "/story/[userId]", params: { userId: next[0], next: next.slice(1).join(",") } });
    else router.back();
  }, [p.next]);

  const goNext = useCallback(() => {
    if (stories && idx + 1 < stories.length) {
      setReady(false);
      setIdx(idx + 1);
    } else finish();
  }, [stories, idx, finish]);
  const goBack = useCallback(() => {
    setReady(false);
    setIdx((i) => Math.max(0, i - 1));
  }, []);

  // Mark as viewed.
  const storyId = story?.id;
  useEffect(() => {
    if (storyId && !isMine) markStoryViewed(storyId).catch(() => undefined);
  }, [storyId, isMine]);

  // The timer: the bar fills over the story's length; pausing keeps its place.
  const progress = useSharedValue(0);
  const elapsed = useRef(0);
  const startedAt = useRef(0);
  const duration = story ? (story.media_kind === "video" ? (story.duration_ms ?? 15000) : PHOTO_MS) : PHOTO_MS;
  useEffect(() => {
    elapsed.current = 0;
    progress.set(0);
  }, [storyId, progress]);
  useEffect(() => {
    if (!story || paused) return;
    const remaining = Math.max(0, duration - elapsed.current);
    startedAt.current = Date.now();
    progress.set(withTiming(1, { duration: remaining, easing: Easing.linear }));
    const t = setTimeout(goNext, remaining);
    return () => {
      clearTimeout(t);
      cancelAnimation(progress);
      elapsed.current += Date.now() - startedAt.current;
    };
  }, [story, paused, duration, goNext, progress]);

  const bar = useAnimatedStyle(() => ({ width: `${progress.get() * 100}%` }));

  async function toggleLike() {
    if (!story) return;
    tapLight();
    const like = !story.liked;
    setStories((list) => list?.map((s) => (s.id === story.id ? { ...s, liked: like } : s)) ?? list);
    await likeStory(story.id, like).catch(() => undefined);
  }

  async function sendReply() {
    const text = reply.trim();
    if (!text || !story) return;
    setReply("");
    setTyping(false);
    try {
      const conv = await openChatWithPlayer(owner.name.replace(/^@/, ""));
      await sendChatMessage(conv, { kind: "text", body: `↩️ Replied to your story: ${text}` });
      buzzSuccess();
      setNote("Sent to your chat");
      setTimeout(() => setNote(null), 1800);
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Couldn't send.");
    }
  }

  if (!stories || !story) {
    return (
      <View style={[styles.screen, styles.center]}>
        <ActivityIndicator color={LIME} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      {/* the photo / video; tap left = back, right = next, hold = pause */}
      <Pressable
        style={StyleSheet.absoluteFill}
        onPressIn={() => setHeld(true)}
        onPressOut={() => setHeld(false)}
        onPress={(e) => (e.nativeEvent.locationX < 120 ? goBack() : goNext())}
        delayLongPress={200}
      >
        <StoryMedia key={story.id} story={story} paused={paused} onReady={() => setReady(true)} />
      </Pressable>

      {/* progress bars + who */}
      <View style={[styles.top, { paddingTop: insets.top + spacing.sm }]} pointerEvents="box-none">
        <View style={styles.bars}>
          {stories.map((s, i) => (
            <View key={s.id} style={styles.track}>
              {i < idx ? <View style={[styles.fill, styles.full]} /> : i === idx ? <Animated.View style={[styles.fill, bar]} /> : null}
            </View>
          ))}
        </View>
        <View style={styles.who}>
          <Avatar path={owner.avatar} name={owner.name.replace(/^@/, "")} size={34} />
          <Text style={styles.whoName} numberOfLines={1}>
            {owner.name}
          </Text>
          <Text style={styles.whoTime}>{timeAgo(story.created_at)}</Text>
          {isMine ? (
            <Text style={styles.audience}>
              · {story.audience === "list" ? (story.list_name ?? "List") : story.audience === "following" ? "People I follow" : "Followers"}
            </Text>
          ) : null}
          <View style={styles.flex1} />
          {isMine ? (
            <Pressable onPress={() => setSheet("menu")} hitSlop={10} accessibilityLabel="Story options">
              <MaterialCommunityIcons name="dots-horizontal" size={26} color="#FFFFFF" />
            </Pressable>
          ) : null}
          <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Close">
            <MaterialCommunityIcons name="close" size={28} color="#FFFFFF" />
          </Pressable>
        </View>
      </View>

      {/* caption + actions */}
      <View style={[styles.bottom, { paddingBottom: insets.bottom + spacing.md }]} pointerEvents="box-none">
        {story.caption ? (
          <Animated.View entering={FadeIn.duration(200)} style={styles.caption}>
            <Text style={styles.captionText}>{story.caption}</Text>
          </Animated.View>
        ) : null}
        {note ? <Text style={styles.note}>{note}</Text> : null}
        {isMine ? (
          <View style={styles.actions}>
            <Pressable style={styles.pill} onPress={() => setSheet("viewers")}>
              <MaterialCommunityIcons name="eye-outline" size={18} color="#FFFFFF" />
              <Text style={styles.pillText}>
                {story.views ?? 0} · ❤️ {story.likes ?? 0}
              </Text>
            </Pressable>
            <Pressable style={styles.pill} onPress={() => setSheet("comments")}>
              <MaterialCommunityIcons name="comment-outline" size={18} color="#FFFFFF" />
              <Text style={styles.pillText}>{story.comments}</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.actions}>
            {owner.name.startsWith("@") ? (
              <TextInput
                value={reply}
                onChangeText={setReply}
                onFocus={() => setTyping(true)}
                onBlur={() => setTyping(false)}
                onSubmitEditing={sendReply}
                placeholder="Reply privately..."
                placeholderTextColor="rgba(255,255,255,0.7)"
                returnKeyType="send"
                style={[styles.replyInput, noFocusRing]}
              />
            ) : (
              <View style={styles.flex1} />
            )}
            {reply.trim() ? (
              <Pressable onPress={sendReply} hitSlop={8} accessibilityLabel="Send reply">
                <MaterialCommunityIcons name="send" size={26} color={LIME} />
              </Pressable>
            ) : (
              <>
                <Pressable onPress={toggleLike} hitSlop={8} accessibilityLabel="Like">
                  <Animated.View key={String(story.liked)} entering={ZoomIn.duration(220)}>
                    <MaterialCommunityIcons
                      name={story.liked ? "heart" : "heart-outline"}
                      size={30}
                      color={story.liked ? "#FF3B6B" : "#FFFFFF"}
                    />
                  </Animated.View>
                </Pressable>
                <Pressable onPress={() => setSheet("comments")} hitSlop={8} style={styles.commentBtn} accessibilityLabel="Comments">
                  <MaterialCommunityIcons name="comment-outline" size={28} color="#FFFFFF" />
                  {story.comments ? <Text style={styles.count}>{story.comments}</Text> : null}
                </Pressable>
              </>
            )}
          </View>
        )}
      </View>

      <Sheet open={sheet === "comments"} onClose={() => setSheet(null)} title="Comments">
        <Comments
          storyId={story.id}
          canModerate={isMine}
          onCount={(n) => setStories((l) => l?.map((s) => (s.id === story.id ? { ...s, comments: n } : s)) ?? l)}
        />
      </Sheet>
      <Sheet open={sheet === "viewers"} onClose={() => setSheet(null)} title="Viewers">
        <Viewers storyId={story.id} />
      </Sheet>
      <Sheet open={sheet === "menu"} onClose={() => setSheet(null)} title="Your story">
        <Pressable
          style={styles.menuItem}
          onPress={async () => {
            await deleteStory(story.id);
            setSheet(null);
            const rest = stories.filter((s) => s.id !== story.id);
            if (!rest.length) router.back();
            else {
              setStories(rest);
              setIdx((i) => Math.min(i, rest.length - 1));
            }
          }}
        >
          <MaterialCommunityIcons name="delete-outline" size={22} color="#FF5C5C" />
          <Text style={styles.menuDanger}>Delete this story</Text>
        </Pressable>
      </Sheet>
    </KeyboardAvoidingView>
  );
}

// A photo or a video (videos play while not paused).
function StoryMedia({ story, paused, onReady }: { story: Story; paused: boolean; onReady: () => void }) {
  if (story.layout) return <LayoutMedia story={story} paused={paused} onReady={onReady} />;
  return <PlainMedia story={story} paused={paused} onReady={onReady} />;
}

// A story made in the editor: redrawn from its layout, as big as fits.
function LayoutMedia({ story, paused, onReady }: { story: Story; paused: boolean; onReady: () => void }) {
  const { width, height } = useWindowDimensions();
  const w = Math.min(width, height / CANVAS_RATIO);
  useEffect(() => {
    const t = setTimeout(onReady, 300); // pieces load their own pictures
    return () => clearTimeout(t);
  }, [onReady]);
  return (
    <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
      {story.layout ? <StoryCanvas layout={story.layout} width={w} paused={paused} /> : null}
    </View>
  );
}

function PlainMedia({ story, paused, onReady }: { story: Story; paused: boolean; onReady: () => void }) {
  const url = useStoryUrl(story.media_path);
  if (!url)
    return <View style={[StyleSheet.absoluteFill, styles.center]}>{url === undefined ? <ActivityIndicator color={LIME} /> : null}</View>;
  return story.media_kind === "video" ? (
    <StoryVideo url={url} paused={paused} onReady={onReady} />
  ) : (
    <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="contain" onLoad={onReady} transition={150} />
  );
}

function StoryVideo({ url, paused, onReady }: { url: string; paused: boolean; onReady: () => void }) {
  const player = useVideoPlayer(url, (pl) => {
    pl.loop = false;
  });
  useEffect(() => {
    const sub = player.addListener("statusChange", ({ status }) => {
      if (status === "readyToPlay") onReady();
    });
    return () => sub.remove();
  }, [player, onReady]);
  useEffect(() => {
    if (paused) player.pause();
    else player.play();
  }, [paused, player]);
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls={false} />;
}

function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.flex1} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <Pressable style={styles.backdrop} onPress={onClose}>
          <Animated.View entering={SlideInDown.duration(220)} style={[styles.sheet, { paddingBottom: insets.bottom + spacing.md }]}>
            <Pressable>
              <Text style={styles.sheetTitle}>{title}</Text>
              {children}
            </Pressable>
          </Animated.View>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Comments({ storyId, canModerate, onCount }: { storyId: string; canModerate: boolean; onCount: (n: number) => void }) {
  const [list, setList] = useState<StoryComment[] | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    fetchStoryComments(storyId)
      .then((rows) => {
        setList(rows);
        onCount(rows.length);
      })
      .catch(() => setList([]));
  }, [storyId, onCount]);
  useEffect(load, [load]);

  async function send() {
    const body = text.trim();
    if (!body) return;
    setText("");
    setError(null);
    try {
      await commentStory(storyId, body);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't comment.");
    }
  }

  return (
    <View style={styles.gap}>
      {!list ? (
        <ActivityIndicator color={LIME} />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(c) => c.id}
          style={styles.sheetList}
          ListEmptyComponent={<Text style={styles.muted}>No comments yet. Be the first.</Text>}
          renderItem={({ item }) => (
            <View style={styles.personRow}>
              <Avatar path={item.avatar_path} name={item.name.replace(/^@/, "")} size={32} />
              <View style={styles.flex1}>
                <Text style={styles.personName}>
                  {item.name} <Text style={styles.muted}>· {timeAgo(item.created_at)}</Text>
                </Text>
                <Text style={styles.commentText}>{item.body}</Text>
              </View>
              {item.mine || canModerate ? (
                <Pressable onPress={() => deleteStoryComment(item.id).then(load)} hitSlop={8}>
                  <MaterialCommunityIcons name="delete-outline" size={18} color="rgba(255,255,255,0.6)" />
                </Pressable>
              ) : null}
            </View>
          )}
        />
      )}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={styles.commentBar}>
        <TextInput
          value={text}
          onChangeText={setText}
          onSubmitEditing={send}
          placeholder="Add a comment..."
          placeholderTextColor="rgba(255,255,255,0.5)"
          maxLength={300}
          returnKeyType="send"
          style={[styles.commentInput, noFocusRing]}
        />
        <Pressable onPress={send} hitSlop={8}>
          <MaterialCommunityIcons name="send" size={24} color={LIME} />
        </Pressable>
      </View>
    </View>
  );
}

function Viewers({ storyId }: { storyId: string }) {
  const [list, setList] = useState<StoryViewer[] | null>(null);
  useEffect(() => {
    fetchStoryViewers(storyId)
      .then(setList)
      .catch(() => setList([]));
  }, [storyId]);
  if (!list) return <ActivityIndicator color={LIME} />;
  return (
    <FlatList
      data={list}
      keyExtractor={(v) => v.user_id}
      style={styles.sheetList}
      ListEmptyComponent={<Text style={styles.muted}>No views yet.</Text>}
      renderItem={({ item }) => (
        <View style={styles.personRow}>
          <Avatar path={item.avatar_path} name={item.name.replace(/^@/, "")} size={36} />
          <View style={styles.flex1}>
            <Text style={styles.personName}>{item.name}</Text>
            <Text style={styles.muted}>{timeAgo(item.viewed_at)}</Text>
          </View>
          {item.liked ? <MaterialCommunityIcons name="heart" size={20} color="#FF3B6B" /> : null}
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#000000",
  },
  center: {
    alignItems: "center",
    justifyContent: "center",
  },
  flex1: {
    flex: 1,
  },
  gap: {
    gap: spacing.sm,
  },
  top: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    paddingHorizontal: spacing.sm,
    gap: spacing.sm,
  },
  bars: {
    flexDirection: "row",
    gap: 4,
  },
  track: {
    flex: 1,
    height: 3,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.35)",
    overflow: "hidden",
  },
  fill: {
    height: 3,
    backgroundColor: "#FFFFFF",
  },
  full: {
    width: "100%",
  },
  who: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  whoName: {
    color: "#FFFFFF",
    fontWeight: "900",
    fontSize: fontSize.md,
    maxWidth: 160,
  },
  whoTime: {
    color: "rgba(255,255,255,0.75)",
    fontSize: 12,
  },
  audience: {
    color: "rgba(255,255,255,0.75)",
    fontSize: 12,
  },
  bottom: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  caption: {
    alignSelf: "center",
    backgroundColor: "rgba(0,0,0,0.55)",
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    maxWidth: "90%",
  },
  captionText: {
    color: "#FFFFFF",
    fontWeight: "700",
    textAlign: "center",
  },
  note: {
    alignSelf: "center",
    color: LIME,
    fontWeight: "800",
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  replyInput: {
    flex: 1,
    color: "#FFFFFF",
    fontSize: fontSize.md,
    borderColor: "rgba(255,255,255,0.6)",
    borderWidth: 1.5,
    borderRadius: radius.pill,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  commentBtn: {
    alignItems: "center",
  },
  count: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(0,0,0,0.55)",
    borderRadius: radius.pill,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  pillText: {
    color: "#FFFFFF",
    fontWeight: "800",
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: "#16161A",
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
  },
  sheetTitle: {
    color: "#FFFFFF",
    fontSize: fontSize.lg,
    fontWeight: "900",
    marginBottom: spacing.sm,
  },
  sheetList: {
    maxHeight: 340,
  },
  personRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: 6,
  },
  personName: {
    color: "#FFFFFF",
    fontWeight: "800",
  },
  commentText: {
    color: "#FFFFFF",
  },
  muted: {
    color: "rgba(255,255,255,0.6)",
    fontSize: 12,
  },
  error: {
    color: "#FF5C5C",
  },
  commentBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    borderTopColor: "rgba(255,255,255,0.15)",
    borderTopWidth: 1,
    paddingTop: spacing.sm,
  },
  commentInput: {
    flex: 1,
    color: "#FFFFFF",
    fontSize: fontSize.md,
    paddingVertical: spacing.sm,
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  menuDanger: {
    color: "#FF5C5C",
    fontWeight: "800",
    fontSize: fontSize.md,
  },
});
