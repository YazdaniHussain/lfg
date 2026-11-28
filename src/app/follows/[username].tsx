import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from "react-native";

import { Appear } from "@/components/appear";
import { Avatar } from "@/components/avatar";
import { SegmentedControl } from "@/components/form/segmented-control";
import { PressableScale } from "@/components/pressable-scale";
import { RequirePlayer } from "@/components/require-player";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { fetchFollowList, type FollowKind, type FollowPerson } from "@/lib/follows";

export default function FollowsScreen() {
  const { username, kind } = useLocalSearchParams<{ username: string; kind?: FollowKind }>();
  return (
    <RequirePlayer action="see followers">
      <Follows username={username} initialKind={kind === "following" ? "following" : "followers"} />
    </RequirePlayer>
  );
}

// A player's followers or the people they follow. Tap someone to open their profile.
function Follows({ username, initialKind }: { username: string; initialKind: FollowKind }) {
  const [kind, setKind] = useState<FollowKind>(initialKind);
  const [people, setPeople] = useState<FollowPerson[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;
    fetchFollowList(username, kind)
      .then((list) => {
        if (!ignore) setPeople(list);
      })
      .catch((e: Error) => {
        if (!ignore) setError(e.message);
      });
    return () => {
      ignore = true;
    };
  }, [username, kind]);

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: `@${username}` }} />
      <View style={styles.header}>
        <SegmentedControl
          options={[
            { value: "followers", label: "Followers" },
            { value: "following", label: "Following" },
          ]}
          value={kind}
          onChange={(k) => {
            setPeople(null);
            setKind(k);
          }}
        />
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {!people ? (
        <ActivityIndicator style={styles.spinner} color={colors.accent} />
      ) : (
        <FlatList
          key={kind} // switching re-mounts the list so the rows stagger in again
          data={people}
          keyExtractor={(p) => p.username}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <Appear index={0} style={styles.empty}>
              <MaterialCommunityIcons name="account-group-outline" size={44} color={colors.textMuted} />
              <Text style={styles.muted}>{kind === "followers" ? "No followers yet." : "Not following anyone yet."}</Text>
            </Appear>
          }
          renderItem={({ item, index }) => (
            <Appear index={index}>
              <PressableScale
                style={styles.row}
                onPress={() => router.push({ pathname: "/u/[username]", params: { username: item.username } })}
              >
                <Avatar path={item.avatar_path} name={item.username} size={44} />
                <Text style={styles.name} numberOfLines={1}>
                  @{item.username}
                </Text>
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
  name: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "800",
  },
  empty: {
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xxl,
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
