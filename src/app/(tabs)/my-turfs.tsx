import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";

import { Appear } from "@/components/appear";
import { EmptyState } from "@/components/empty-state";
import { PrimaryButton } from "@/components/form/primary-button";
import { limeRefresh } from "@/components/lime-refresh";
import { DocCheckPill } from "@/components/owner/docs-badge";
import { StatusPill } from "@/components/owner/status-pill";
import { PressableScale } from "@/components/pressable-scale";
import { SkeletonList } from "@/components/skeleton";
import { SPORT_ICONS } from "@/constants/sports";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { fetchMyTurfs, type MyTurf } from "@/lib/owner";
import { mediaUrl } from "@/lib/turfs";

export default function MyTurfsScreen() {
  const [turfs, setTurfs] = useState<MyTurf[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [refreshing, setRefreshing] = useState(false); // pull to refresh

  // Reload whenever this tab comes into view (e.g. after listing a turf).
  const load = useCallback(() => {
    fetchMyTurfs()
      .then((rows) => {
        setTurfs(rows);
        setError(null);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => {
        setLoading(false);
        setRefreshing(false);
      });
  }, []);
  useFocusEffect(load);

  if (loading) {
    return (
      <View style={styles.screen}>
        <SkeletonList count={3} />
      </View>
    );
  }

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.content}
      data={turfs}
      keyExtractor={(t) => t.id}
      refreshControl={limeRefresh(refreshing, () => {
        setRefreshing(true);
        load();
      })}
      ListHeaderComponent={
        <View style={styles.header}>
          <PrimaryButton title="+ List a new turf" onPress={() => router.push("/list-turf")} />
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </View>
      }
      ListEmptyComponent={
        <EmptyState
          icon="soccer-field"
          title="No turfs yet"
          text="List your first turf. It goes live as soon as it passes the checks."
        />
      }
      renderItem={({ item, index }) => (
        <Appear index={index}>
          <PressableScale
            style={styles.card}
            onPress={() => router.push({ pathname: "/owner-turf/[id]", params: { id: item.id } })}
          >
            {item.photo_paths[0] ? (
              <Image source={{ uri: mediaUrl(item.photo_paths[0]) }} style={styles.thumb} contentFit="cover" />
            ) : (
              <View style={[styles.thumb, styles.thumbIcon]}>
                <MaterialCommunityIcons name={SPORT_ICONS[item.sports[0]]} size={30} color={colors.accent} />
              </View>
            )}
            <View style={styles.cardText}>
              <Text style={styles.name} numberOfLines={1}>
                {item.name}
              </Text>
              <View style={styles.pills}>
                <StatusPill status={item.status} />
                {item.licence_path ? <DocCheckPill status={item.doc_check_status} /> : null}
              </View>
              {item.status === "hidden" && item.hidden_reason ? (
                <Text style={styles.reason}>{item.hidden_reason}</Text>
              ) : null}
              <Text style={styles.muted}>
                Licence {item.licence_masked} · {item.licence_path ? "file on record" : "no file"}
              </Text>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={24} color={colors.textMuted} />
          </PressableScale>
        </Appear>
      )}
    />
  );
}

const styles = StyleSheet.create({
  pills: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
  },
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  header: {
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  thumb: {
    width: 72,
    height: 72,
    borderRadius: radius.md,
  },
  thumbIcon: {
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
  },
  cardText: {
    flex: 1,
    gap: 4,
  },
  name: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "800",
  },
  reason: {
    color: colors.danger,
    fontSize: fontSize.sm,
  },
  muted: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.md,
  },
});
