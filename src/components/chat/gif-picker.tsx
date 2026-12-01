import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { colors, fontSize, noFocusRing, radius, spacing } from "@/constants/theme";
import { supabase } from "@/lib/supabase";

export type PickedGif = { url: string; width: number; height: number };
type Gif = PickedGif & { id: string; preview: string; title: string };

// GIF or sticker search (GIPHY) through our own Edge Function "gif-search".
export function GifPicker({ onPick, type = "gifs" }: { onPick: (g: PickedGif) => void; type?: "gifs" | "stickers" }) {
  const [q, setQ] = useState("");
  const [gifs, setGifs] = useState<Gif[] | null>(null);
  const [notReady, setNotReady] = useState(false);

  // Search as you type (a short pause first, so we don't call on every letter).
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      supabase.functions.invoke("gif-search", { body: { q, type } }).then(({ data }) => {
        if (cancelled) return;
        setNotReady(Boolean(data?.notReady));
        setGifs((data?.gifs as Gif[]) ?? []);
      });
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [q, type]);

  return (
    <View style={styles.wrap}>
      <View style={styles.search}>
        <MaterialCommunityIcons name="magnify" size={20} color={colors.textMuted} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder={type === "stickers" ? "Search stickers: skill issue, siuuu, bruh..." : "Search GIFs"}
          placeholderTextColor={colors.textMuted}
          style={[styles.input, noFocusRing]}
          autoCorrect={false}
        />
      </View>
      {notReady ? (
        <Text style={styles.note}>
          {type === "stickers" ? "GIPHY stickers" : "GIFs"} need a free GIPHY key. Add GIPHY_API_KEY in Supabase, Edge Functions, Secrets,
          and they appear here.
        </Text>
      ) : !gifs ? (
        <ActivityIndicator color={colors.accent} style={styles.spinner} />
      ) : (
        <FlatList
          data={gifs}
          keyExtractor={(g) => g.id}
          numColumns={3}
          columnWrapperStyle={styles.gridRow}
          contentContainerStyle={styles.grid}
          ListEmptyComponent={<Text style={styles.note}>No GIFs found.</Text>}
          renderItem={({ item }) => (
            <Pressable style={styles.cell} onPress={() => onPick({ url: item.url, width: item.width, height: item.height })}>
              <Image source={{ uri: item.preview }} style={styles.gif} contentFit={type === "stickers" ? "contain" : "cover"} />
            </Pressable>
          )}
        />
      )}
      <Text style={styles.powered}>Powered by GIPHY</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    height: 360,
    gap: spacing.sm,
  },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
  },
  input: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.md,
    paddingVertical: spacing.sm,
  },
  spinner: {
    marginTop: spacing.xl,
  },
  grid: {
    gap: 6,
  },
  gridRow: {
    gap: 6,
  },
  cell: {
    flex: 1,
    aspectRatio: 1,
    borderRadius: radius.sm,
    overflow: "hidden",
    backgroundColor: colors.border,
  },
  gif: {
    width: "100%",
    height: "100%",
  },
  note: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    textAlign: "center",
    marginTop: spacing.lg,
  },
  powered: {
    color: colors.textMuted,
    fontSize: 10,
    textAlign: "right",
  },
});
