import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from "react-native";

import { Appear } from "@/components/appear";
import { PrimaryButton } from "@/components/form/primary-button";
import { DocCheckPill } from "@/components/owner/docs-badge";
import { StatusPill } from "@/components/owner/status-pill";
import { PressableScale } from "@/components/pressable-scale";
import { SPORT_ICONS } from "@/constants/sports";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { fetchMyTurfs, type MyTurf } from "@/lib/owner";
import { mediaUrl } from "@/lib/turfs";

export default function MyTurfsScreen() {
  const [turfs, setTurfs] = useState<MyTurf[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Reload whenever this tab comes into view (e.g. after listing a turf).
  useFocusEffect(
    useCallback(() => {
      fetchMyTurfs()
        .then((rows) => {
          setTurfs(rows);
          setError(null);
        })
        .catch((e: Error) => setError(e.message))
        .finally(() => setLoading(false));
    }, [])
  );

  if (loading) {
    return <ActivityIndicator style={styles.centre} size="large" color={colors.accent} />;
  }

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.content}
      data={turfs}
      keyExtractor={(t) => t.id}
      ListHeaderComponent={
        <View style={styles.header}>
          <PrimaryButton title="+ List a new turf" onPress={() => router.push("/list-turf")} />
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </View>
      }
      ListEmptyComponent={
        <Appear index={1} style={styles.empty}>
          <MaterialCommunityIcons name="soccer-field" size={56} color={colors.accent} />
          <Text style={styles.emptyTitle}>No turfs yet</Text>
          <Text style={styles.muted}>List your first turf. It goes live as soon as it passes the checks.</Text>
        </Appear>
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
  centre: {
    flex: 1,
    backgroundColor: colors.background,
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
  empty: {
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.xxl,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "800",
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.md,
  },
});
