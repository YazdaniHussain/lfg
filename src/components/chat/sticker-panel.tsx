import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { GifPicker, type PickedGif } from "@/components/chat/gif-picker";
import { STICKER_CATEGORIES, STICKERS, StickerView } from "@/components/chat/sticker-pack";
import { colors, fontSize, radius, spacing } from "@/constants/theme";

type Tab = "lfg" | "giphy";

// The sticker sheet: LFG's own meme pack (by category), GIPHY's searchable
// meme stickers, and "From a photo" (opens the photo sticker maker).
export function StickerPanel(props: {
  onPickLfg: (id: string) => void;
  onPickGiphy: (g: PickedGif) => void;
  onFromPhoto: () => void;
}) {
  const [tab, setTab] = useState<Tab>("lfg");
  const [cat, setCat] = useState(STICKER_CATEGORIES[0].id);

  return (
    <View style={styles.wrap}>
      <View style={styles.tabs}>
        {(
          [
            { id: "lfg", label: "LFG pack" },
            { id: "giphy", label: "GIPHY" },
          ] as const
        ).map((t) => (
          <Pressable key={t.id} onPress={() => setTab(t.id)} style={[styles.tab, tab === t.id && styles.tabOn]}>
            <Text style={[styles.tabText, tab === t.id && styles.tabTextOn]}>{t.label}</Text>
          </Pressable>
        ))}
        <Pressable onPress={props.onFromPhoto} style={[styles.tab, styles.photoTab]}>
          <MaterialCommunityIcons name="image-plus" size={16} color={colors.accent} />
          <Text style={[styles.tabText, styles.photoText]}>From a photo</Text>
        </Pressable>
      </View>

      {tab === "giphy" ? (
        <GifPicker type="stickers" onPick={props.onPickGiphy} />
      ) : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cats}>
            {STICKER_CATEGORIES.map((c) => (
              <Pressable key={c.id} onPress={() => setCat(c.id)} style={[styles.cat, cat === c.id && styles.catOn]}>
                <Text style={[styles.catText, cat === c.id && styles.catTextOn]}>{c.label}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <ScrollView style={styles.grid} contentContainerStyle={styles.gridInner}>
            {STICKERS.filter((s) => s.cat === cat).map((s) => (
              <Pressable key={s.id} onPress={() => props.onPickLfg(s.id)} style={styles.cell}>
                <StickerView id={s.id} size={96} />
              </Pressable>
            ))}
          </ScrollView>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.sm,
  },
  tabs: {
    flexDirection: "row",
    gap: spacing.xs,
  },
  tab: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderColor: colors.border,
    borderWidth: 1.5,
  },
  tabOn: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  tabText: {
    color: colors.text,
    fontWeight: "700",
    fontSize: fontSize.sm,
  },
  tabTextOn: {
    color: colors.onAccent,
    fontWeight: "900",
  },
  photoTab: {
    marginLeft: "auto",
    borderColor: colors.accent,
  },
  photoText: {
    color: colors.accent,
  },
  cats: {
    gap: spacing.xs,
  },
  cat: {
    paddingVertical: 4,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.background,
  },
  catOn: {
    backgroundColor: colors.accentSurface,
  },
  catText: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
  catTextOn: {
    color: colors.accent,
    fontWeight: "900",
  },
  grid: {
    maxHeight: 330,
  },
  gridInner: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-around",
    rowGap: spacing.md,
    paddingVertical: spacing.sm,
  },
  cell: {
    width: "32%",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 100,
  },
});
