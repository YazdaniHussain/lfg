import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { Image } from "expo-image";
import { router, useFocusEffect, useNavigation } from "expo-router";
import { useCallback, useEffect, useId, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";

import { AccountSwitcher } from "@/components/account-switcher";
import { Appear } from "@/components/appear";
import { Avatar } from "@/components/avatar";
import { HeaderActions } from "@/components/header-actions";
import { limeRefresh } from "@/components/lime-refresh";
import { PressableScale } from "@/components/pressable-scale";
import { ProfileMenu } from "@/components/profile-menu";
import { ProfilePhotos } from "@/components/reviews/profile-photos";
import { StoryRing, useStoryRing } from "@/components/stories/story-ring";
import { IconTabs, UserPosts } from "@/components/feed/posts-section";
import { SmallButton } from "@/components/small-button";
import { StatsCard } from "@/components/stats/stats-card";
import { StatusPill } from "@/components/owner/status-pill";
import { SPORT_ICONS } from "@/constants/sports";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { fetchMyFollowCounts, type FollowCounts } from "@/lib/follows";
import { fetchMyTurfs, type MyTurf } from "@/lib/owner";
import { fetchPublicProfile, type ProfilePhoto } from "@/lib/profiles";
import { fetchMyStats, setShowUsername, uploadAvatar, type MyStats } from "@/lib/stats";
import { supabase } from "@/lib/supabase";
import { mediaUrl } from "@/lib/turfs";

export default function ProfileScreen() {
  const { session, profile, leaveGuestMode, signOut, refreshProfile } = useAuth();
  const navigation = useNavigation();
  const [signingOut, setSigningOut] = useState(false);
  const [stats, setStats] = useState<MyStats | null>(null);
  const [follow, setFollow] = useState<FollowCounts | null>(null); // followers / following / turfs
  const [myTurfs, setMyTurfs] = useState<MyTurf[] | null>(null); // owners: their turfs grid
  const [photos, setPhotos] = useState<ProfilePhoto[] | null>(null); // your review photos (grid below)
  const [uploading, setUploading] = useState(false);
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const isOwner = profile?.role === "owner";
  const username = profile?.username ?? null;
  const myStory = useStoryRing({ me: true }); // my live story, if any
  const [gridPick, setGrid] = useState<"posts" | "photos" | "turfs" | null>(null);
  const grid = gridPick ?? (isOwner ? "turfs" : "posts"); // owners start on their turfs

  // Top-right on this tab: search, bell and the ☰ menu.
  useEffect(() => {
    navigation.setOptions({
      headerRight: () => <HeaderActions onMenu={session ? () => setMenuOpen(true) : undefined} />,
    });
  }, [navigation, session]);

  const loadCounts = useCallback(() => {
    fetchMyFollowCounts()
      .then(setFollow)
      .catch(() => setFollow(null));
  }, []);

  // Fresh numbers every time the tab comes into view (and on pull to refresh).
  const loadAll = useCallback(async () => {
    if (!session) return;
    loadCounts();
    if (isOwner) {
      await fetchMyTurfs()
        .then(setMyTurfs)
        .catch(() => setMyTurfs([]));
      return;
    }
    await Promise.all([
      fetchMyStats()
        .then(setStats)
        .catch(() => setStats(null)),
      username
        ? fetchPublicProfile(username)
            .then((p) => setPhotos(p?.photos ?? []))
            .catch(() => setPhotos([]))
        : null,
    ]);
  }, [session, isOwner, username, loadCounts]);

  useFocusEffect(
    useCallback(() => {
      loadAll();
    }, [loadAll])
  );

  const [refreshing, setRefreshing] = useState(false);
  function refresh() {
    setRefreshing(true);
    loadAll().finally(() => setRefreshing(false));
  }

  // Live: someone follows you (or your turf) -> you get a notification ->
  // refresh the counts right then, while you're looking at the tab.
  const channelId = useId();
  const userId = session?.user.id ?? null;
  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`profile-follows:${userId}:${channelId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` }, (payload) => {
        const kind = (payload.new as { kind?: string }).kind;
        if (kind === "new_follower" || kind === "turf_follower") loadCounts();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, channelId, loadCounts]);

  // Guest (browsing without an account)
  if (!session) {
    return (
      <View style={styles.guest}>
        <MaterialCommunityIcons name="account-circle-outline" size={64} color={colors.textMuted} />
        <Text style={styles.guestTitle}>You&apos;re browsing as a guest</Text>
        <Text style={styles.guestText}>Log in or create an account to book and join games.</Text>
        <View style={styles.buttonRow}>
          <SmallButton title="Log in" accent onPress={() => router.push("/login")} />
          {/* Leaving guest mode makes the root layout show the welcome screen. */}
          <SmallButton title="Create account" onPress={leaveGuestMode} />
        </View>
      </View>
    );
  }
  const myId = session.user.id;

  async function handleSignOut() {
    setSigningOut(true);
    await signOut(); // root layout then switches to the welcome screen
  }

  async function changeAvatar() {
    setMessage(null);
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true, // square crop on phones
      aspect: [1, 1],
      quality: 0.7,
    });
    if (result.canceled) return;
    setUploading(true);
    try {
      await uploadAvatar(myId, result.assets[0], profile?.avatar_path ?? null);
      await refreshProfile();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Couldn't change the photo.");
    } finally {
      setUploading(false);
    }
  }

  async function setPrivate(isPrivate: boolean) {
    setSavingPrivacy(true);
    setMessage(null);
    try {
      await setShowUsername(myId, !isPrivate);
      await refreshProfile();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Couldn't save that.");
    } finally {
      setSavingPrivacy(false);
    }
  }

  // Your lists: by username for players; "me" for owners (they have none).
  const openList = (kind: "followers" | "following") => () =>
    router.push({ pathname: "/follows/[username]", params: { username: username ?? "me", kind } });

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={session ? limeRefresh(refreshing, refresh) : undefined}
    >
      {/* One row: photo (tap to change; with a live story, tap to watch it), then the counts. */}
      <Appear index={0} style={styles.top}>
        {myStory ? (
          <StoryRing row={myStory} size={84}>
            <Avatar path={profile?.avatar_path ?? null} name={profile?.full_name ?? "?"} size={84} />
          </StoryRing>
        ) : (
          <PressableScale onPress={changeAvatar} disabled={uploading} accessibilityLabel="Change profile photo">
            <Avatar path={profile?.avatar_path ?? null} name={profile?.full_name ?? "?"} size={84} />
            <View style={styles.cameraBadge}>
              {uploading ? (
                <ActivityIndicator size="small" color={colors.onAccent} />
              ) : (
                <MaterialCommunityIcons name="camera" size={14} color={colors.onAccent} />
              )}
            </View>
          </PressableScale>
        )}

        <View style={styles.counts}>
          {isOwner ? <Count value={follow?.turfs} label="Turfs" /> : <Count value={stats?.games_played} label="Games" />}
          <Count value={follow?.followers} label="Followers" onPress={openList("followers")} />
          <Count value={follow?.following} label="Following" onPress={openList("following")} />
        </View>
      </Appear>

      {/* Name, @username + role, bio: compact, under the row. */}
      <Appear index={1} style={styles.about}>
        <Text style={styles.name} numberOfLines={1}>
          {profile?.full_name ?? "Profile not found"}
        </Text>
        <View style={styles.handleRow}>
          {/* Players: @username. Owners: their phone (only they see it). */}
          <Text style={styles.handle}>{isOwner ? profile?.phone : `@${username}`}</Text>
          <View style={styles.rolePill}>
            <Text style={styles.roleText}>{isOwner ? "Turf owner" : "Player"}</Text>
          </View>
          {!isOwner && profile && !profile.is_public ? (
            <MaterialCommunityIcons name="lock-outline" size={14} color={colors.textMuted} />
          ) : null}
        </View>
        {profile?.bio ? <Text style={styles.bio}>{profile.bio}</Text> : null}
      </Appear>

      {/* Players: the stats card (games, hours, favourite turf, streak). */}
      {!isOwner ? stats ? <StatsCard stats={stats} /> : <ActivityIndicator color={colors.accent} style={styles.spinner} /> : null}

      {/* The grid: Posts | Turf photos (players) or My turfs | Posts (owners). */}
      <IconTabs
        value={grid}
        onChange={setGrid}
        options={
          isOwner
            ? [
                { value: "turfs", icon: "soccer-field", label: "My turfs" },
                { value: "posts", icon: "grid", label: "Posts" },
              ]
            : [
                { value: "posts", icon: "grid", label: "Posts" },
                { value: "photos", icon: "star-outline", label: "Turf photos" },
              ]
        }
      />
      {grid === "posts" ? <UserPosts userId={myId} isMe /> : null}

      {/* Players: your turf photos from reviews, right here (tap to view or delete). */}
      {grid === "photos" && !isOwner && username && photos ? (
        // key: after a refresh the grid starts from the fresh list.
        <ProfilePhotos key={photos.map((ph) => ph.path).join(",")} photos={photos} isMe username={username} />
      ) : null}

      {/* Owners: their turfs, like a photo grid. Tap one to manage it. */}
      {grid === "turfs" && isOwner && myTurfs ? (
        <Appear index={2} style={styles.turfSection}>
          {myTurfs.length === 0 ? (
            <Text style={styles.handle}>No turfs yet. List one from the My turfs tab.</Text>
          ) : (
            <View style={styles.turfGrid}>
              {myTurfs.map((t) => (
                <PressableScale
                  key={t.id}
                  style={styles.turfTile}
                  onPress={() => router.push({ pathname: "/owner-turf/[id]", params: { id: t.id } })}
                >
                  {t.photo_paths[0] ? (
                    <Image source={{ uri: mediaUrl(t.photo_paths[0]) }} style={styles.turfPhoto} contentFit="cover" />
                  ) : (
                    <View style={[styles.turfPhoto, styles.turfIcon]}>
                      <MaterialCommunityIcons name={SPORT_ICONS[t.sports[0]]} size={36} color={colors.accent} />
                    </View>
                  )}
                  <View style={styles.turfInfo}>
                    <Text style={styles.turfName} numberOfLines={1}>
                      {t.name}
                    </Text>
                    <StatusPill status={t.status} />
                  </View>
                </PressableScale>
              ))}
            </View>
          )}
        </Appear>
      ) : null}

      {message ? <Text style={styles.message}>{message}</Text> : null}

      <ProfileMenu
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        isOwner={isOwner}
        isPrivate={!(profile?.is_public ?? true)}
        savingPrivacy={savingPrivacy}
        signingOut={signingOut}
        onEditProfile={() => router.push("/edit-profile")}
        onViewProfile={() =>
          isOwner
            ? router.push({ pathname: "/owner/[id]", params: { id: myId } }) // owners: their public owner page
            : username && router.push({ pathname: "/u/[username]", params: { username } })
        }
        onStatsSticker={() => router.push({ pathname: "/sticker", params: { kind: "stats" } })}
        onTogglePrivate={setPrivate}
        onSignOut={handleSignOut}
        onSwitchAccount={() => setSwitcherOpen(true)}
        onAppIcon={() => router.push("/app-icon")}
        onPrivacy={() => router.push("/privacy")}
        onDeleteAccount={() => router.push("/delete-account")}
        onChatSettings={() => router.push("/chat-settings")}
        onBlocked={() => router.push("/blocked")}
        onStoryArchive={() => router.push("/story-archive")}
        onChangePhoto={changeAvatar}
        onNewPost={() => router.push("/post/new")}
        onFeed={() => router.push("/feed")}
        onNewStory={() => router.push("/story/new")}
        onStoryLists={() => router.push("/story-lists")}
        onHiddenChats={() => router.push("/hidden-chats")}
        onListTurf={() => router.push("/list-turf")}
      />
      <AccountSwitcher open={switcherOpen} onClose={() => setSwitcherOpen(false)} />
    </ScrollView>
  );
}

// A big number with a label; tappable when it opens a list.
function Count({ value, label, onPress }: { value: number | undefined; label: string; onPress?: () => void }) {
  return (
    <PressableScale style={styles.count} onPress={onPress} disabled={!onPress}>
      <Text style={styles.countValue}>{value ?? "–"}</Text>
      <Text style={styles.countLabel}>{label}</Text>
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
    gap: spacing.lg,
  },
  top: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.lg,
  },
  cameraBadge: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 28,
    height: 28,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    borderColor: colors.background,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  counts: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "space-around",
  },
  count: {
    alignItems: "center",
    minWidth: 64,
  },
  countValue: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "900",
  },
  countLabel: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  turfSection: {
    gap: spacing.md,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "800",
  },
  turfGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  turfTile: {
    width: "48.8%",
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    overflow: "hidden",
  },
  turfPhoto: {
    width: "100%",
    aspectRatio: 4 / 3,
  },
  turfIcon: {
    backgroundColor: colors.accentSurface,
    alignItems: "center",
    justifyContent: "center",
  },
  turfInfo: {
    padding: spacing.sm,
    gap: spacing.xs,
    alignItems: "flex-start",
  },
  turfName: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  about: {
    gap: spacing.xs,
    marginTop: -spacing.sm,
  },
  name: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "800",
  },
  handleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  handle: {
    color: colors.textMuted,
    fontSize: fontSize.md,
  },
  rolePill: {
    borderColor: colors.accent,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingVertical: 1,
    paddingHorizontal: spacing.sm,
  },
  roleText: {
    color: colors.accent,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
  bio: {
    color: colors.text,
    fontSize: fontSize.md,
    lineHeight: 20,
  },
  buttonRow: {
    flexDirection: "row",
    gap: spacing.sm,
    alignSelf: "stretch",
  },
  spinner: {
    marginVertical: spacing.xl,
  },
  message: {
    color: colors.danger,
    fontSize: fontSize.md,
    textAlign: "center",
  },
  guest: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
    gap: spacing.md,
  },
  guestTitle: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "800",
  },
  guestText: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    textAlign: "center",
  },
});
