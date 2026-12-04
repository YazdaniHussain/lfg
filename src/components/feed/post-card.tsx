import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { ActivityIndicator, FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, SlideInDown, useAnimatedStyle, useSharedValue, withSequence, withTiming, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar } from "@/components/avatar";
import { ReportSheet } from "@/components/report-sheet";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { deletePost, fetchPostLikers, likePost, postLink, untagPost, usePostPhoto, type Post, type PostLiker } from "@/lib/feed-posts";
import { tapLight } from "@/lib/haptics";
import { timeAgo } from "@/lib/notification-types";
import { shareToWhatsApp } from "@/lib/share";

type Props = {
  post: Post;
  onChange?: (post: Post) => void; // liked / untagged: the list keeps the new numbers
  onDeleted?: () => void;
  onComments?: () => void; // default: open the post page
};

// Open someone's profile: players by @username, owners by id.
export function openAuthor(p: { user_id: string; username: string | null; is_owner: boolean }) {
  if (p.is_owner || !p.username) router.push({ pathname: "/owner/[id]", params: { id: p.user_id } });
  else router.push({ pathname: "/u/[username]", params: { username: p.username } });
}

// One post: who + turf tag, swipeable photos (double-tap = like, with a
// heart burst), ♥ 💬 ↗, likes, caption, comments link, time.
export function PostCard({ post, onChange, onDeleted, onComments }: Props) {
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(0);
  const [sheet, setSheet] = useState<null | "menu" | "share" | "likers">(null);
  const [note, setNote] = useState<string | null>(null);
  const [moreCaption, setMoreCaption] = useState(false);
  const [reporting, setReporting] = useState(false);
  const lastTap = useRef(0);
  const heart = useSharedValue(0);

  const height = width ? width / post.ratio : 0;
  const openComments = onComments ?? (() => router.push({ pathname: "/post/[id]", params: { id: post.id } }));

  async function setLiked(like: boolean) {
    if (like === post.liked) return;
    tapLight();
    onChange?.({ ...post, liked: like, likes: post.likes + (like ? 1 : -1) });
    await likePost(post.id, like).catch(() => onChange?.(post)); // put it back if it failed
  }

  // Double-tap the photo: like + a big heart pops and fades.
  function onPhotoTap() {
    const now = Date.now();
    if (now - lastTap.current < 280) {
      heart.set(withSequence(withTiming(1, { duration: 180 }), withTiming(1, { duration: 350 }), withTiming(0, { duration: 200 })));
      void setLiked(true);
    }
    lastTap.current = now;
  }
  const heartStyle = useAnimatedStyle(() => ({ opacity: heart.get(), transform: [{ scale: 0.4 + 0.8 * heart.get() }] }));

  function flash(text: string) {
    setNote(text);
    setTimeout(() => setNote(null), 1800);
  }

  return (
    <View style={styles.card}>
      {/* who + where */}
      <View style={styles.head}>
        <Pressable onPress={() => openAuthor(post)} style={styles.who} hitSlop={4}>
          <Avatar path={post.avatar_path} name={post.author.replace(/^@/, "")} size={34} />
          <View style={styles.flex1}>
            <Text style={styles.author} numberOfLines={1}>
              {post.author}
              {post.is_owner ? <Text style={styles.ownerTag}> · Turf owner</Text> : null}
            </Text>
            {post.turf_id && post.turf_name ? (
              <Pressable onPress={() => router.push({ pathname: "/turf/[id]", params: { id: post.turf_id! } })} hitSlop={4}>
                <Text style={styles.turf} numberOfLines={1}>
                  <MaterialCommunityIcons name="map-marker" size={12} color={colors.accent} /> {post.turf_name}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </Pressable>
        <Pressable onPress={() => setSheet("menu")} hitSlop={10} accessibilityLabel="Post options">
          <MaterialCommunityIcons name="dots-horizontal" size={22} color={colors.text} />
        </Pressable>
      </View>

      {/* photos: swipe; tap twice to like */}
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={[styles.photos, { height }]}>
        {width ? (
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
            onScroll={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
            scrollEventThrottle={64}
          >
            {post.media_paths.map((path) => (
              <Pressable key={path} onPress={onPhotoTap} style={{ width, height }}>
                <PostPhoto path={path} />
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
        <Animated.View pointerEvents="none" style={[styles.bigHeart, heartStyle]}>
          <MaterialCommunityIcons name="heart" size={96} color="#FFFFFF" />
        </Animated.View>
        {post.media_paths.length > 1 ? (
          <View style={styles.counter}>
            <Text style={styles.counterText}>
              {page + 1}/{post.media_paths.length}
            </Text>
          </View>
        ) : null}
      </View>

      {/* ♥ 💬 ↗ + dots */}
      <View style={styles.actions}>
        <Pressable onPress={() => setLiked(!post.liked)} hitSlop={8} accessibilityLabel={post.liked ? "Unlike" : "Like"}>
          <Animated.View key={String(post.liked)} entering={ZoomIn.duration(220)}>
            <MaterialCommunityIcons name={post.liked ? "heart" : "heart-outline"} size={27} color={post.liked ? "#FF3B6B" : colors.text} />
          </Animated.View>
        </Pressable>
        <Pressable onPress={openComments} hitSlop={8} accessibilityLabel="Comments">
          <MaterialCommunityIcons name="comment-outline" size={25} color={colors.text} />
        </Pressable>
        <Pressable onPress={() => setSheet("share")} hitSlop={8} accessibilityLabel="Share">
          <MaterialCommunityIcons name="send-outline" size={25} color={colors.text} />
        </Pressable>
        <View style={styles.flex1} />
        {post.media_paths.length > 1 ? (
          <View style={styles.dots}>
            {post.media_paths.map((p, i) => (
              <View key={p} style={[styles.dot, i === page && styles.dotOn]} />
            ))}
          </View>
        ) : null}
      </View>

      <View style={styles.body}>
        {post.likes > 0 ? (
          <Pressable onPress={() => setSheet("likers")} hitSlop={4}>
            <Text style={styles.likes}>
              {post.likes} {post.likes === 1 ? "like" : "likes"}
            </Text>
          </Pressable>
        ) : null}
        {post.caption ? (
          <Text style={styles.caption} numberOfLines={moreCaption ? undefined : 3} onPress={() => setMoreCaption(true)}>
            <Text style={styles.author}>{post.author} </Text>
            {post.caption}
          </Text>
        ) : null}
        {post.comments > 0 ? (
          <Pressable onPress={openComments} hitSlop={4}>
            <Text style={styles.muted}>{post.comments === 1 ? "View 1 comment" : `View all ${post.comments} comments`}</Text>
          </Pressable>
        ) : null}
        <Text style={styles.time}>{timeAgo(post.created_at)}</Text>
        {note ? (
          <Animated.Text entering={FadeIn} style={styles.note}>
            {note}
          </Animated.Text>
        ) : null}
      </View>

      {/* ⋯ menu */}
      <Sheet open={sheet === "menu"} onClose={() => setSheet(null)}>
        <SheetItem
          icon="link-variant"
          label="Copy link"
          onPress={() => {
            setSheet(null);
            Clipboard.setStringAsync(postLink(post.id)).then(() => flash("Link copied"));
          }}
        />
        {post.turf_mine && post.turf_id ? (
          <SheetItem
            icon="map-marker-remove-outline"
            label="Remove my turf's tag"
            onPress={async () => {
              setSheet(null);
              await untagPost(post.id).catch(() => undefined);
              onChange?.({ ...post, turf_id: null, turf_name: null, turf_mine: false });
            }}
          />
        ) : null}
        {!post.mine ? (
          <SheetItem
            icon="flag-outline"
            label="Report post"
            danger
            onPress={() => {
              setSheet(null);
              setReporting(true);
            }}
          />
        ) : null}
        {post.mine ? (
          <SheetItem
            icon="delete-outline"
            label="Delete post"
            danger
            onPress={async () => {
              setSheet(null);
              try {
                await deletePost(post.id);
                onDeleted?.();
              } catch (e) {
                flash(e instanceof Error ? e.message : "Couldn't delete.");
              }
            }}
          />
        ) : null}
      </Sheet>

      {/* share */}
      <Sheet open={sheet === "share"} onClose={() => setSheet(null)}>
        <SheetItem
          icon="send-circle-outline"
          label="Send in an LFG chat"
          onPress={() => {
            setSheet(null);
            router.push({ pathname: "/share", params: { post: post.id, author: `${post.author}'s` } });
          }}
        />
        <SheetItem
          icon="whatsapp"
          label="WhatsApp"
          onPress={() => {
            setSheet(null);
            void shareToWhatsApp(`Check out this post by ${post.author} on LFG: ${postLink(post.id)}`);
          }}
        />
        <SheetItem
          icon="link-variant"
          label="Copy link"
          onPress={() => {
            setSheet(null);
            Clipboard.setStringAsync(postLink(post.id)).then(() => flash("Link copied"));
          }}
        />
      </Sheet>

      {reporting ? <ReportSheet kind="post" targetId={post.id} onClose={() => setReporting(false)} /> : null}

      <Sheet open={sheet === "likers"} onClose={() => setSheet(null)} title="Likes">
        <Likers postId={post.id} onOpen={() => setSheet(null)} />
      </Sheet>
    </View>
  );
}

// One photo from the private bucket (a grey box while its link loads).
export function PostPhoto({ path }: { path: string }) {
  const url = usePostPhoto(path);
  if (!url) return <View style={[StyleSheet.absoluteFill, styles.loading]} />;
  return <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />;
}

function Likers({ postId, onOpen }: { postId: string; onOpen: () => void }) {
  const [list, setList] = useState<PostLiker[] | null>(null);
  useEffect(() => {
    fetchPostLikers(postId)
      .then(setList)
      .catch(() => setList([]));
  }, [postId]);
  if (!list) return <ActivityIndicator color={colors.accent} />;
  return (
    <FlatList
      data={list}
      keyExtractor={(l) => l.user_id}
      style={styles.sheetList}
      ListEmptyComponent={<Text style={styles.muted}>No likes yet.</Text>}
      renderItem={({ item }) => (
        <Pressable
          style={styles.person}
          onPress={() => {
            onOpen();
            openAuthor(item);
          }}
        >
          <Avatar path={item.avatar_path} name={item.name.replace(/^@/, "")} size={36} />
          <Text style={styles.author}>{item.name}</Text>
          {item.is_owner ? <Text style={styles.ownerTag}>Turf owner</Text> : null}
        </Pressable>
      )}
    />
  );
}

function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Animated.View entering={SlideInDown.duration(220)} style={[styles.sheet, { paddingBottom: insets.bottom + spacing.md }]}>
          <Pressable>
            {title ? <Text style={styles.sheetTitle}>{title}</Text> : null}
            {children}
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];
function SheetItem({ icon, label, onPress, danger }: { icon: IconName; label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable style={({ pressed }) => [styles.item, pressed && styles.itemPressed]} onPress={onPress}>
      <MaterialCommunityIcons name={icon} size={22} color={danger ? colors.danger : colors.text} />
      <Text style={[styles.itemText, danger && styles.danger]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.background,
    paddingBottom: spacing.md,
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  who: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  flex1: {
    flex: 1,
  },
  author: {
    color: colors.text,
    fontWeight: "800",
    fontSize: fontSize.sm,
  },
  ownerTag: {
    color: colors.textMuted,
    fontWeight: "600",
    fontSize: 12,
  },
  turf: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: "700",
  },
  photos: {
    width: "100%",
    backgroundColor: colors.card,
    overflow: "hidden",
  },
  loading: {
    backgroundColor: colors.card,
  },
  bigHeart: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  counter: {
    position: "absolute",
    top: spacing.sm,
    right: spacing.sm,
    backgroundColor: "rgba(0,0,0,0.6)",
    borderRadius: radius.pill,
    paddingVertical: 2,
    paddingHorizontal: 8,
  },
  counterText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.lg,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  dots: {
    flexDirection: "row",
    gap: 4,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.border,
  },
  dotOn: {
    backgroundColor: colors.accent,
  },
  body: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
    gap: 3,
  },
  likes: {
    color: colors.text,
    fontWeight: "800",
    fontSize: fontSize.sm,
  },
  caption: {
    color: colors.text,
    fontSize: fontSize.sm,
  },
  muted: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  time: {
    color: colors.textMuted,
    fontSize: 11,
  },
  note: {
    color: colors.accent,
    fontWeight: "800",
    fontSize: fontSize.sm,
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
  sheetTitle: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "900",
    marginBottom: spacing.sm,
  },
  sheetList: {
    maxHeight: 380,
  },
  person: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: 6,
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: radius.sm,
  },
  itemPressed: {
    backgroundColor: colors.border,
  },
  itemText: {
    color: colors.text,
    fontWeight: "700",
    fontSize: fontSize.md,
  },
  danger: {
    color: colors.danger,
  },
});
