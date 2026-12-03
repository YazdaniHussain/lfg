import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from "react-native";

import { Appear } from "@/components/appear";
import { Avatar } from "@/components/avatar";
import { EmptyState } from "@/components/empty-state";
import { PrimaryButton } from "@/components/form/primary-button";
import { SegmentedControl } from "@/components/form/segmented-control";
import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { fetchFollowList, type FollowKind, type FollowRow } from "@/lib/follows";
import { mediaUrl } from "@/lib/turfs";

// username "me" = your own lists (owners have no username).
export default function FollowsScreen() {
  const { username, kind } = useLocalSearchParams<{ username: string; kind?: FollowKind }>();
  const { session } = useAuth();
  if (!session) {
    return (
      <View style={styles.centre}>
        <Text style={styles.muted}>Log in to see followers.</Text>
        <View style={styles.loginButton}>
          <PrimaryButton title="Log in" onPress={() => router.push("/login")} />
        </View>
      </View>
    );
  }
  return <Follows username={username === "me" ? null : username} initialKind={kind === "following" ? "following" : "followers"} />;
}

// Followers or Following: players (open their profile) and turfs (open the turf).
function Follows({ username, initialKind }: { username: string | null; initialKind: FollowKind }) {
  const [kind, setKind] = useState<FollowKind>(initialKind);
  const [rows, setRows] = useState<FollowRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;
    fetchFollowList(username, kind)
      .then((list) => {
        if (!ignore) setRows(list);
      })
      .catch((e: Error) => {
        if (!ignore) setError(e.message);
      });
    return () => {
      ignore = true;
    };
  }, [username, kind]);

  function open(row: FollowRow) {
    if (row.kind === "turf") router.push({ pathname: "/turf/[id]", params: { id: row.ref } });
    else if (row.kind === "owner") router.push({ pathname: "/owner/[id]", params: { id: row.ref } });
    else router.push({ pathname: "/u/[username]", params: { username: row.ref } });
  }

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: username ? `@${username}` : "You" }} />
      <View style={styles.header}>
        <SegmentedControl
          options={[
            { value: "followers", label: "Followers" },
            { value: "following", label: "Following" },
          ]}
          value={kind}
          onChange={(k) => {
            setRows(null);
            setKind(k);
          }}
        />
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {!rows ? (
        <ActivityIndicator style={styles.spinner} color={colors.accent} />
      ) : (
        <FlatList
          key={kind} // switching re-mounts the list so the rows stagger in again
          data={rows}
          keyExtractor={(r) => `${r.kind}-${r.ref}`}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <EmptyState
              icon="account-group-outline"
              title={kind === "followers" ? "No followers yet" : "Not following anyone yet"}
              text={
                kind === "followers"
                  ? "Play games and share your stickers to get noticed."
                  : "Follow players and turfs to hear about their games."
              }
            />
          }
          renderItem={({ item, index }) => (
            <Appear index={index}>
              <PressableScale style={styles.row} onPress={() => open(item)}>
                {item.kind === "turf" ? (
                  item.avatar_path ? (
                    <Image source={{ uri: mediaUrl(item.avatar_path) }} style={styles.turfPhoto} contentFit="cover" />
                  ) : (
                    <View style={[styles.turfPhoto, styles.turfIcon]}>
                      <MaterialCommunityIcons name="soccer-field" size={22} color={colors.onAccent} />
                    </View>
                  )
                ) : (
                  <Avatar path={item.avatar_path} name={item.kind === "owner" ? item.label : item.ref} size={44} />
                )}
                <View style={styles.flex1}>
                  <Text style={styles.name} numberOfLines={1}>
                    {item.label}
                  </Text>
                  {item.kind === "turf" ? <Text style={styles.tag}>Turf</Text> : null}
                  {item.kind === "owner" ? <Text style={styles.tag}>Turf owner</Text> : null}
                </View>
                {item.is_private ? <MaterialCommunityIcons name="lock-outline" size={16} color={colors.textMuted} /> : null}
                <MaterialCommunityIcons name="chevron-right" size={22} color={colors.textMuted} />
              </PressableScale>
            </Appear>
          )}
        />
      )}
    </View>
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
    gap: spacing.md,
  },
  loginButton: {
    alignSelf: "stretch",
  },
  header: {
    padding: spacing.lg,
    paddingBottom: spacing.sm,
  },
  list: {
    padding: spacing.lg,
    paddingTop: spacing.sm,
    gap: spacing.sm,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  turfPhoto: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
  },
  turfIcon: {
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  flex1: {
    flex: 1,
  },
  name: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "800",
  },
  tag: {
    color: colors.accent,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
  muted: {
    color: colors.textMuted,
    fontSize: fontSize.md,
  },
  spinner: {
    marginTop: spacing.xl,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.md,
    textAlign: "center",
  },
});
