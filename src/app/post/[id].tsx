import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, { FadeInDown, FadeOut, LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar } from "@/components/avatar";
import { EmptyState } from "@/components/empty-state";
import { openAuthor, PostCard } from "@/components/feed/post-card";
import { colors, fontSize, noFocusRing, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { commentPost, deletePostComment, fetchPost, fetchPostComments, type Post, type PostComment } from "@/lib/feed-posts";
import { timeAgo } from "@/lib/notification-types";
import { ReportSheet } from "@/components/report-sheet";

// One post with all its comments and a comment box at the bottom.
// Opened from grids, the feed, notifications and shared links.
export default function PostScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const headerHeight = useHeaderHeight();
  const insets = useSafeAreaInsets();
  const [post, setPost] = useState<Post | null | undefined>(undefined); // undefined = loading, null = not available
  const [comments, setComments] = useState<PostComment[]>([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reporting, setReporting] = useState<string | null>(null); // a comment being reported
  const input = useRef<ComponentRef<typeof TextInput>>(null);

  const loadComments = useCallback(() => {
    fetchPostComments(id)
      .then(setComments)
      .catch(() => setComments([]));
  }, [id]);

  useEffect(() => {
    if (!session) return; // logged out: the "log in" message below
    fetchPost(id)
      .then((p) => setPost(p ?? null))
      .catch(() => setPost(null));
    loadComments();
  }, [id, session, loadComments]);

  async function send() {
    const body = text.trim();
    if (!body || !post) return;
    setSending(true);
    setError(null);
    try {
      await commentPost(post.id, body);
      setText("");
      setPost({ ...post, comments: post.comments + 1 });
      loadComments();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't comment.");
    } finally {
      setSending(false);
    }
  }

  async function remove(c: PostComment) {
    setComments((list) => list.filter((x) => x.id !== c.id));
    if (post) setPost({ ...post, comments: Math.max(0, post.comments - 1) });
    await deletePostComment(c.id).catch(loadComments);
  }

  if (session && post === undefined) {
    return (
      <View style={styles.centre}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }
  if (!session || !post) {
    return (
      <View style={styles.centre}>
        <Stack.Screen options={{ title: "Post" }} />
        <EmptyState
          icon="image-off-outline"
          title={session ? "This post isn't available" : "Log in to see this post"}
          text={session ? "It was deleted, or the account is private." : "Posts are for LFG members."}
        />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding" keyboardVerticalOffset={headerHeight}>
      <Stack.Screen options={{ title: post.author }} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <PostCard post={post} onChange={setPost} onDeleted={() => router.back()} onComments={() => input.current?.focus()} />
        <View style={styles.comments}>
          {comments.map((c) => (
            <Animated.View
              key={c.id}
              entering={FadeInDown.duration(220)}
              exiting={FadeOut}
              layout={LinearTransition}
              style={styles.comment}
            >
              <Pressable onPress={() => openAuthor(c)} hitSlop={4}>
                <Avatar path={c.avatar_path} name={c.name.replace(/^@/, "")} size={30} />
              </Pressable>
              <View style={styles.flex1}>
                <Text style={styles.commentText}>
                  <Text style={styles.name} onPress={() => openAuthor(c)}>
                    {c.name}
                  </Text>
                  {c.is_owner ? <Text style={styles.muted}> · Turf owner</Text> : null} {c.body}
                </Text>
                <Text style={styles.time}>{timeAgo(c.created_at)}</Text>
              </View>
              {c.user_id !== session?.user.id ? (
                <Pressable onPress={() => setReporting(c.id)} hitSlop={8} accessibilityLabel="Report comment">
                  <MaterialCommunityIcons name="flag-outline" size={17} color={colors.textMuted} />
                </Pressable>
              ) : null}
              {c.can_delete ? (
                <Pressable onPress={() => remove(c)} hitSlop={8} accessibilityLabel="Delete comment">
                  <MaterialCommunityIcons name="delete-outline" size={18} color={colors.textMuted} />
                </Pressable>
              ) : null}
            </Animated.View>
          ))}
          {comments.length === 0 ? <Text style={styles.muted}>No comments yet. Say something nice.</Text> : null}
        </View>
      </ScrollView>

      {reporting ? <ReportSheet kind="post_comment" targetId={reporting} onClose={() => setReporting(null)} /> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <View style={[styles.bar, { paddingBottom: insets.bottom + spacing.sm }]}>
        <TextInput
          ref={input}
          value={text}
          onChangeText={setText}
          placeholder="Add a comment..."
          placeholderTextColor={colors.textMuted}
          maxLength={500}
          multiline
          style={[styles.input, noFocusRing]}
        />
        <Pressable onPress={send} disabled={!text.trim() || sending} hitSlop={8} accessibilityLabel="Post comment">
          {sending ? (
            <ActivityIndicator color={colors.accent} />
          ) : (
            <MaterialCommunityIcons name="send" size={24} color={text.trim() ? colors.accent : colors.textMuted} />
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  centre: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  content: {
    paddingBottom: spacing.lg,
  },
  comments: {
    paddingHorizontal: spacing.md,
    gap: spacing.md,
    borderTopColor: colors.border,
    borderTopWidth: 1,
    paddingTop: spacing.md,
  },
  comment: {
    flexDirection: "row",
    gap: spacing.sm,
    alignItems: "flex-start",
  },
  flex1: {
    flex: 1,
  },
  commentText: {
    color: colors.text,
    fontSize: fontSize.sm,
  },
  name: {
    fontWeight: "800",
  },
  muted: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  time: {
    color: colors.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.sm,
    textAlign: "center",
  },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    borderTopColor: colors.border,
    borderTopWidth: 1,
    backgroundColor: colors.background,
  },
  input: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.md,
    maxHeight: 100,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
});
