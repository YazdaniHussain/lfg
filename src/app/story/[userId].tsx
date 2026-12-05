import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Linking,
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
  FadeInDown,
  FadeOut,
  LinearTransition,
  SlideInDown,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  ZoomIn,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar } from "@/components/avatar";
import { StoryCanvas } from "@/components/stories/story-canvas";
import { CANVAS_RATIO, clipLength } from "@/lib/story-layout";
import { fontSize, noFocusRing, radius, spacing } from "@/constants/theme";
import { buzzSuccess, tapLight } from "@/lib/haptics";
import { timeAgo } from "@/lib/notification-types";
import {
  commentStory,
  deleteStory,
  deleteStoryComment,
  endsIn,
  fetchStoryComments,
  fetchStoryFeed,
  fetchStoryViewers,
  fetchUserStories,
  likeStory,
  markStoryViewed,
  replyStory,
  setStoryLiveComments,
  useStoryUrl,
  type Story,
  type StoryComment,
  type StoryViewer,
} from "@/lib/stories";
import { ReportSheet } from "@/components/report-sheet";
import { MusicTimeContext, useStoryMusic } from "@/components/stories/story-music";
import { StickerLiveContext, type StickerLive } from "@/components/stories/story-stickers";
import { answerSticker, fetchStickerResults, type QuestionResult, type StickerResults } from "@/lib/story-stickers";
import type { StickerItem } from "@/lib/story-layout";

const PHOTO_MS = 6000;

// Close the viewer; opened from a link (e.g. a notification) there is nothing to go back to.
const leave = () => (router.canGoBack() ? router.back() : router.replace("/"));
const LIME = "#C6FF00";

// Watch one person's stories: progress bars, tap right / left for next /
// back, hold to pause. Others: reply privately, like, comment. Yours: who
// viewed (likers first) and comments in one sheet, live comments, delete.
// After the last story, the next person.
export default function StoryScreen() {
  const p = useLocalSearchParams<{ userId: string; name?: string; avatar?: string; next?: string }>();
  const insets = useSafeAreaInsets();
  const [owner, setOwner] = useState({ name: p.name ?? "", avatar: p.avatar || null });
  const [stories, setStories] = useState<Story[] | null>(null);
  const [idx, setIdx] = useState(0);
  const [held, setHeld] = useState(false); // finger down
  const [sheet, setSheet] = useState<null | "comments" | "activity" | "menu">(null);
  const [typing, setTyping] = useState(false);
  const [reply, setReply] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [ready, setReady] = useState(false); // media loaded
  const [report, setReport] = useState<{ kind: "story" | "story_comment"; id: string } | null>(null);
  // 068: stickers: their results for this story, and the sheet one opened
  const [stickerData, setStickerData] = useState<{ storyId: string; results: StickerResults } | null>(null);
  const [stickerSheet, setStickerSheet] = useState<null | { kind: "ask" | "answers"; item: StickerItem } | { kind: "link"; url: string }>(
    null
  );
  const [answerText, setAnswerText] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [barH, setBarH] = useState(90); // the bottom bar's height (live comments sit above it)
  const isMine = owner.name === "Your story";
  const story = stories?.[idx] ?? null;
  const paused = held || sheet !== null || typing || !ready || report !== null || stickerSheet !== null;

  // Load this person's stories (start at the first one I haven't seen).
  useEffect(() => {
    fetchUserStories(p.userId)
      .then((list) => {
        setStories(list);
        const firstNew = list.findIndex((s) => !s.seen);
        setIdx(firstNew > 0 ? firstNew : 0);
        if (!list.length) leave();
      })
      .catch(() => leave());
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
    else leave();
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

  // Stickers: load this story's results (polls, sliders, questions); countdowns tick.
  const stickerStoryId = story?.layout?.items.some((i) => i.type === "sticker") ? story.id : null;
  const loadStickers = useCallback(() => {
    if (!stickerStoryId) return;
    fetchStickerResults(stickerStoryId)
      .then((results) => setStickerData({ storyId: stickerStoryId, results }))
      .catch(() => undefined);
  }, [stickerStoryId]);
  useEffect(() => {
    loadStickers();
    if (!stickerStoryId) return;
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, [loadStickers, stickerStoryId]);
  const stickerResults = stickerData && stickerData.storyId === stickerStoryId ? stickerData.results : {};

  async function answer(stickerId: string, a: { choice?: number; value?: number; body?: string }) {
    if (!story) return;
    tapLight();
    try {
      await answerSticker(story.id, stickerId, a);
      buzzSuccess();
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Couldn't send.");
      setTimeout(() => setNote(null), 2200);
    }
    loadStickers();
  }

  const live: StickerLive = {
    mine: isMine,
    results: stickerResults,
    now,
    vote: (id, choice) => answer(id, { choice }),
    slide: (id, value) => answer(id, { value }),
    ask: (item) => {
      setAnswerText("");
      setStickerSheet({ kind: "ask", item });
    },
    showAnswers: (item) => setStickerSheet({ kind: "answers", item }),
    openLink: (url) => setStickerSheet({ kind: "link", url }),
  };

  // Mark as viewed.
  const storyId = story?.id;
  useEffect(() => {
    if (storyId && !isMine) markStoryViewed(storyId).catch(() => undefined);
  }, [storyId, isMine]);

  // The timer: the bar fills over the story's length; pausing keeps its place.
  const progress = useSharedValue(0);
  const elapsed = useRef(0);
  const startedAt = useRef(0);
  const duration = story
    ? story.media_kind === "video"
      ? (story.duration_ms ?? 15000)
      : story.layout?.music
        ? clipLength(story.layout.music) * 1000 // a photo with a song shows as long as its song part
        : PHOTO_MS
    : PHOTO_MS;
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
      await replyStory(story.id, text);
      buzzSuccess();
      setNote("Sent to your chat");
      setTimeout(() => setNote(null), 1800);
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Couldn't send.");
    }
  }

  async function toggleLive() {
    if (!story) return;
    const on = !story.live_comments;
    setStories((list) => list?.map((s) => (s.id === story.id ? { ...s, live_comments: on } : s)) ?? list);
    setSheet(null);
    await setStoryLiveComments(story.id, on).catch(() => undefined);
  }

  if (!stories || !story) {
    return (
      <View style={[styles.screen, styles.center]}>
        <ActivityIndicator color={LIME} />
      </View>
    );
  }

  return (
    // "padding" on both phones: the keyboard pushes the bottom bar (reply box) up
    <KeyboardAvoidingView style={styles.screen} behavior="padding">
      {/* the photo / video; tap left = back, right = next, hold = pause */}
      <Pressable
        style={StyleSheet.absoluteFill}
        onPressIn={() => setHeld(true)}
        onPressOut={() => setHeld(false)}
        onPress={(e) => (e.nativeEvent.locationX < 120 ? goBack() : goNext())}
        delayLongPress={200}
      >
        <StoryMedia key={story.id} story={story} paused={paused} onReady={() => setReady(true)} live={live} />
      </Pressable>

      {story.live_comments && !typing ? <LiveComments key={story.id} storyId={story.id} bottom={barH} /> : null}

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
          <Text style={styles.whoTime}>
            {timeAgo(story.created_at)}
            {isMine ? ` · ${endsIn(story.expires_at)}` : ""}
          </Text>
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
          ) : (
            <Pressable onPress={() => setReport({ kind: "story", id: story.id })} hitSlop={10} accessibilityLabel="Report story">
              <MaterialCommunityIcons name="flag-outline" size={22} color="#FFFFFF" />
            </Pressable>
          )}
          <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Close">
            <MaterialCommunityIcons name="close" size={28} color="#FFFFFF" />
          </Pressable>
        </View>
      </View>

      {/* caption + actions: in the normal flow at the bottom, so the keyboard lifts them */}
      <View
        style={[styles.bottom, { paddingBottom: typing ? spacing.sm : insets.bottom + spacing.md }]}
        pointerEvents="box-none"
        onLayout={(e) => setBarH(e.nativeEvent.layout.height)}
      >
        {story.caption ? (
          <Animated.View entering={FadeIn.duration(200)} style={styles.caption}>
            <Text style={styles.captionText}>{story.caption}</Text>
          </Animated.View>
        ) : null}
        {note ? <Text style={styles.note}>{note}</Text> : null}
        {isMine ? (
          <View style={styles.actions}>
            {/* one small pill: views · likes · comments, opens the activity sheet */}
            <Pressable style={styles.pill} onPress={() => setSheet("activity")} accessibilityLabel="Viewers and comments">
              <MaterialCommunityIcons name="eye-outline" size={16} color="#FFFFFF" />
              <Text style={styles.pillText}>{story.views ?? 0}</Text>
              <MaterialCommunityIcons name="heart" size={15} color="#FF3B6B" />
              <Text style={styles.pillText}>{story.likes ?? 0}</Text>
              <MaterialCommunityIcons name="comment-outline" size={15} color="#FFFFFF" />
              <Text style={styles.pillText}>{story.comments}</Text>
            </Pressable>
            {story.live_comments ? (
              <Animated.View entering={ZoomIn.duration(200)} style={styles.liveBadge}>
                <Text style={styles.liveBadgeText}>LIVE COMMENTS</Text>
              </Animated.View>
            ) : null}
          </View>
        ) : (
          <View style={styles.actions}>
            <TextInput
              value={reply}
              onChangeText={setReply}
              onFocus={() => setTyping(true)}
              onBlur={() => setTyping(false)}
              onSubmitEditing={sendReply}
              placeholder="Reply privately..."
              placeholderTextColor="rgba(255,255,255,0.7)"
              returnKeyType="send"
              maxLength={500}
              style={[styles.replyInput, noFocusRing]}
            />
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
          onReport={(id) => {
            setSheet(null);
            setReport({ kind: "story_comment", id });
          }}
          canModerate={isMine}
          onCount={(n) => setStories((l) => l?.map((s) => (s.id === story.id ? { ...s, comments: n } : s)) ?? l)}
        />
      </Sheet>
      <Sheet open={sheet === "activity"} onClose={() => setSheet(null)} title="Activity">
        <Activity
          story={story}
          onCount={(n) => setStories((l) => l?.map((s) => (s.id === story.id ? { ...s, comments: n } : s)) ?? l)}
          onReport={(id) => {
            setSheet(null);
            setReport({ kind: "story_comment", id });
          }}
        />
      </Sheet>
      <Sheet open={sheet === "menu"} onClose={() => setSheet(null)} title="Your story">
        <Pressable style={styles.menuItem} onPress={toggleLive}>
          <MaterialCommunityIcons
            name={story.live_comments ? "comment-off-outline" : "comment-text-multiple-outline"}
            size={22}
            color="#FFFFFF"
          />
          <Text style={styles.menuText}>{story.live_comments ? "Turn off live comments" : "Show comments live on the story"}</Text>
        </Pressable>
        <Pressable
          style={styles.menuItem}
          onPress={async () => {
            await deleteStory(story.id);
            setSheet(null);
            const rest = stories.filter((s) => s.id !== story.id);
            if (!rest.length) leave();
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
      {report ? <ReportSheet kind={report.kind} targetId={report.id} onClose={() => setReport(null)} /> : null}

      {/* stickers: answer a question / see the answers / open a link */}
      <Sheet
        open={stickerSheet?.kind === "ask"}
        onClose={() => setStickerSheet(null)}
        title={stickerSheet?.kind === "ask" ? stickerSheet.item.text : ""}
      >
        <View style={styles.commentBar}>
          <TextInput
            value={answerText}
            onChangeText={setAnswerText}
            placeholder="Type your answer..."
            placeholderTextColor="rgba(255,255,255,0.5)"
            maxLength={300}
            autoFocus
            style={[styles.commentInput, noFocusRing]}
          />
          <Pressable
            hitSlop={8}
            accessibilityLabel="Send answer"
            onPress={() => {
              if (stickerSheet?.kind !== "ask" || !answerText.trim()) return;
              answer(stickerSheet.item.id, { body: answerText.trim() });
              setStickerSheet(null);
              setNote("Answer sent");
              setTimeout(() => setNote(null), 1800);
            }}
          >
            <MaterialCommunityIcons name="send" size={24} color={LIME} />
          </Pressable>
        </View>
      </Sheet>
      <Sheet open={stickerSheet?.kind === "answers"} onClose={() => setStickerSheet(null)} title="Answers">
        <FlatList
          data={
            stickerSheet?.kind === "answers" ? ((stickerResults[stickerSheet.item.id] as QuestionResult | undefined)?.answers ?? []) : []
          }
          keyExtractor={(a, i) => `${a.created_at}-${i}`}
          style={styles.sheetList}
          ListEmptyComponent={<Text style={styles.muted}>No answers yet.</Text>}
          renderItem={({ item }) => (
            <View style={styles.personRow}>
              <Avatar path={item.avatar_path} name={item.name.replace(/^@/, "")} size={32} />
              <View style={styles.flex1}>
                <Text style={styles.personName}>
                  {item.name} <Text style={styles.muted}>· {timeAgo(item.created_at)}</Text>
                </Text>
                <Text style={styles.commentText}>{item.body}</Text>
              </View>
            </View>
          )}
        />
      </Sheet>
      <Sheet open={stickerSheet?.kind === "link"} onClose={() => setStickerSheet(null)} title="Open this link?">
        <Text style={styles.commentText}>{stickerSheet?.kind === "link" ? stickerSheet.url : ""}</Text>
        <Text style={styles.muted}>It opens outside LFG. Only open links you trust.</Text>
        <Pressable
          style={styles.menuItem}
          onPress={() => {
            if (stickerSheet?.kind !== "link") return;
            const url = stickerSheet.url;
            setStickerSheet(null);
            if (Platform.OS === "web") window.open(url, "_blank", "noopener");
            else Linking.openURL(url).catch(() => undefined);
          }}
        >
          <MaterialCommunityIcons name="open-in-new" size={22} color={LIME} />
          <Text style={styles.menuText}>Open link</Text>
        </Pressable>
      </Sheet>
    </KeyboardAvoidingView>
  );
}

// A photo or a video (videos play while not paused).
function StoryMedia({ story, paused, onReady, live }: { story: Story; paused: boolean; onReady: () => void; live: StickerLive }) {
  if (story.layout) return <LayoutMedia story={story} paused={paused} onReady={onReady} live={live} />;
  return <PlainMedia story={story} paused={paused} onReady={onReady} />;
}

// A story made in the editor: redrawn from its layout, as big as fits.
function LayoutMedia({ story, paused, onReady, live }: { story: Story; paused: boolean; onReady: () => void; live: StickerLive }) {
  const { width, height } = useWindowDimensions();
  const w = Math.min(width, height / CANVAS_RATIO);
  const songTime = useStoryMusic(story.layout?.music, !paused);
  useEffect(() => {
    const t = setTimeout(onReady, 300); // pieces load their own pictures
    return () => clearTimeout(t);
  }, [onReady]);
  return (
    // box-none: stickers (polls, links...) can be tapped; everything else passes the tap on
    <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="box-none">
      <MusicTimeContext.Provider value={songTime}>
        <StickerLiveContext.Provider value={live}>
          {story.layout ? <StoryCanvas layout={story.layout} width={w} paused={paused} /> : null}
        </StickerLiveContext.Provider>
      </MusicTimeContext.Provider>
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
  // textureView (Android): drawn like a normal view, so live comments can blend with it
  return (
    <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls={false} surfaceType="textureView" />
  );
}

function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.flex1} behavior="padding">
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

// Mine: Viewers (likers first) | Comments, on one small sliding bar.
function Activity({ story, onCount, onReport }: { story: Story; onCount: (n: number) => void; onReport: (commentId: string) => void }) {
  const [tab, setTab] = useState<"viewers" | "comments">("viewers");
  return (
    <View style={styles.gap}>
      <MiniTabs
        value={tab}
        onChange={setTab}
        options={[
          { value: "viewers", label: `Viewers · ${story.views ?? 0}` },
          { value: "comments", label: `Comments · ${story.comments}` },
        ]}
      />
      {tab === "viewers" ? (
        <Viewers storyId={story.id} onShowComments={() => setTab("comments")} />
      ) : (
        <Comments storyId={story.id} canModerate onCount={onCount} onReport={onReport} />
      )}
    </View>
  );
}

// A slim dark bar; a pill slides under the chosen tab.
function MiniTabs<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
}) {
  const [width, setWidth] = useState(0);
  const one = options.length ? width / options.length : 0;
  const x = useSharedValue(0);
  const index = options.findIndex((o) => o.value === value);
  useEffect(() => {
    x.set(withTiming(index * one, { duration: 220, easing: Easing.out(Easing.cubic) }));
  }, [index, one, x]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  return (
    <View style={styles.tabs} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <Animated.View style={[styles.tabPill, { width: one }, pill]} />
      {options.map((o) => (
        <Pressable key={o.value} style={styles.tab} onPress={() => onChange(o.value)}>
          <Text style={[styles.tabText, o.value === value && styles.tabTextOn]}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const LIVE_ROW = 40; // height of one live comment line
const LIVE_SHOWN = 4; // how many float at once

// Comments floating over the story, like a live stream. They play in one by
// one (the newest few), and new ones arrive every 5 seconds.
// The colour trick: each line uses mixBlendMode "difference" = white minus the
// picture behind it, so every pixel of every letter is the opposite colour of
// what's under it (dark on light, light on dark). For that, the lines must be
// direct children of the screen (a fragment), next to the photo.
function LiveComments({ storyId, bottom }: { storyId: string; bottom: number }) {
  const [all, setAll] = useState<StoryComment[]>([]);
  const [shown, setShown] = useState(-1); // how many have floated in (-1 = not loaded)

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetchStoryComments(storyId)
        .then((rows) => {
          if (!alive) return;
          setAll(rows);
          // first load: skip old ones, play only the last few
          setShown((n) => (n < 0 ? Math.max(0, rows.length - LIVE_SHOWN - 2) : n));
        })
        .catch(() => undefined);
    load();
    const t = setInterval(load, 5000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [storyId]);

  // one more comment floats in every 0.9 s until all have
  useEffect(() => {
    if (shown < 0 || shown >= all.length) return;
    const t = setTimeout(() => setShown((n) => n + 1), 900);
    return () => clearTimeout(t);
  }, [shown, all.length]);

  const visible = all.slice(Math.max(0, shown - LIVE_SHOWN), Math.max(0, shown));
  return (
    <>
      {visible.map((c, i) => (
        <Animated.View
          key={c.id}
          entering={FadeInDown.duration(260)}
          exiting={FadeOut.duration(200)}
          layout={LinearTransition.duration(260)}
          pointerEvents="none"
          style={[styles.live, { bottom: bottom + spacing.sm + (visible.length - 1 - i) * LIVE_ROW }]}
        >
          <Text style={styles.liveText} numberOfLines={2}>
            <Text style={styles.liveName}>{c.name}</Text> {c.body}
          </Text>
        </Animated.View>
      ))}
    </>
  );
}

function Comments({
  storyId,
  canModerate,
  onCount,
  onReport,
}: {
  storyId: string;
  canModerate: boolean;
  onCount: (n: number) => void;
  onReport: (commentId: string) => void;
}) {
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
              {!item.mine ? (
                <Pressable onPress={() => onReport(item.id)} hitSlop={8} accessibilityLabel="Report comment">
                  <MaterialCommunityIcons name="flag-outline" size={17} color="rgba(255,255,255,0.6)" />
                </Pressable>
              ) : null}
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

function Viewers({ storyId, onShowComments }: { storyId: string; onShowComments: () => void }) {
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
          {item.commented ? (
            <Pressable onPress={onShowComments} hitSlop={8} accessibilityLabel="See comments">
              <MaterialCommunityIcons name="comment-text-outline" size={19} color="#FFFFFF" />
            </Pressable>
          ) : null}
          {item.liked ? <MaterialCommunityIcons name="heart" size={20} color="#FF3B6B" /> : null}
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: "flex-end", // the bottom bar sits at the bottom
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
    gap: 5,
    backgroundColor: "rgba(0,0,0,0.55)",
    borderRadius: radius.pill,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  pillText: {
    color: "#FFFFFF",
    fontWeight: "800",
  },
  liveBadge: {
    backgroundColor: "#FF3B6B",
    borderRadius: radius.pill,
    paddingVertical: 3,
    paddingHorizontal: 8,
  },
  liveBadgeText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 0.5,
  },
  live: {
    position: "absolute",
    left: spacing.md,
    right: 72,
    height: LIVE_ROW,
    justifyContent: "flex-end",
    mixBlendMode: "difference",
  },
  liveText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  liveName: {
    fontWeight: "900",
  },
  tabs: {
    flexDirection: "row",
    backgroundColor: "rgba(255,255,255,0.08)",
    borderRadius: radius.pill,
    padding: 0,
    height: 32,
  },
  tabPill: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: radius.pill,
    backgroundColor: "rgba(255,255,255,0.18)",
  },
  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  tabText: {
    color: "rgba(255,255,255,0.6)",
    fontSize: 13,
    fontWeight: "700",
  },
  tabTextOn: {
    color: "#FFFFFF",
    fontWeight: "900",
  },
  menuText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: fontSize.md,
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
