import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, ZoomIn } from "react-native-reanimated";

import { BG_DESIGNS, BG_THEMES, BgArt, parseBgKey } from "@/components/chat/chat-backgrounds";
import { colors, fontSize, radius, spacing, theme } from "@/constants/theme";

type Props = {
  current: string | null; // the chat's bg_key
  hasPhoto: boolean; // the chat uses a photo
  busy: boolean;
  onPick: (key: string) => void;
  onPhoto: () => void;
  onRemove: () => void;
};

// Pick the chat's background: a sliding bar of themes (yours first) and that
// theme's 5 designs as little phone screens, plus "Your photo".
export function BackgroundPicker({ current, hasPhoto, busy, onPick, onPhoto, onRemove }: Props) {
  // Order: the chat's current background theme, then your app theme, then the rest.
  const chosen = parseBgKey(current)?.theme;
  const rank = (id: string) => (id === chosen ? 0 : id === theme.id ? 1 : 2);
  const themes = [...BG_THEMES].sort((a, b) => rank(a.id) - rank(b.id));
  const [shown, setShown] = useState(chosen ?? themes[0].id);

  return (
    <View style={styles.wrap}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.themes}>
        {themes.map((t) => (
          <Pressable key={t.id} onPress={() => setShown(t.id)} style={[styles.chip, shown === t.id && styles.chipOn]}>
            <Text style={[styles.chipText, shown === t.id && styles.chipTextOn]}>
              {t.name}
              {t.id === theme.id ? " ✦" : ""}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {/* keyed by theme: the 5 designs pop in when you switch */}
      <ScrollView key={shown} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.designs}>
        {BG_DESIGNS.map((d, i) => {
          const key = `${shown}:${d.id}`;
          const on = current === key;
          return (
            <Animated.View key={d.id} entering={ZoomIn.delay(i * 40).duration(220)}>
              <Pressable
                onPress={() => !busy && onPick(key)}
                style={[styles.thumb, on && styles.thumbOn]}
                accessibilityLabel={`${d.label} background`}
              >
                <View style={styles.thumbArt}>
                  <BgArt theme={shown} design={d.id} />
                  {/* two fake bubbles so you can judge how messages will read */}
                  <View style={[styles.fakeBubble, styles.fakeTheirs]} />
                  <View style={[styles.fakeBubble, styles.fakeMine]} />
                  {on ? (
                    <View style={styles.tick}>
                      <MaterialCommunityIcons name="check" size={14} color={colors.onAccent} />
                    </View>
                  ) : null}
                </View>
                <Text style={[styles.thumbLabel, on && styles.thumbLabelOn]}>{d.label}</Text>
              </Pressable>
            </Animated.View>
          );
        })}
      </ScrollView>

      <View style={styles.row}>
        <Pressable onPress={onPhoto} disabled={busy} style={[styles.action, hasPhoto && styles.actionOn]}>
          <MaterialCommunityIcons name="image-filter-hdr" size={18} color={colors.accent} />
          <Text style={styles.actionText}>{hasPhoto ? "Change photo" : "Your photo"}</Text>
        </Pressable>
        {current || hasPhoto ? (
          <Pressable onPress={onRemove} disabled={busy} style={styles.action}>
            <MaterialCommunityIcons name="close" size={18} color={colors.textMuted} />
            <Text style={[styles.actionText, styles.muted]}>Plain</Text>
          </Pressable>
        ) : null}
        {busy ? (
          <Animated.View entering={FadeIn}>
            <ActivityIndicator color={colors.accent} />
          </Animated.View>
        ) : null}
      </View>
      <Text style={styles.hint}>Both of you see the background. Photos are blurred so messages stay easy to read.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.sm,
  },
  themes: {
    gap: spacing.xs,
  },
  chip: {
    paddingVertical: 5,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderColor: colors.border,
    borderWidth: 1.5,
  },
  chipOn: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  chipText: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: "700",
  },
  chipTextOn: {
    color: colors.onAccent,
    fontWeight: "900",
  },
  designs: {
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  thumb: {
    alignItems: "center",
    gap: 4,
    padding: 3,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: "transparent",
  },
  thumbOn: {
    borderColor: colors.accent,
  },
  thumbArt: {
    width: 78,
    height: 140,
    borderRadius: radius.sm,
    overflow: "hidden",
    backgroundColor: colors.card,
  },
  fakeBubble: {
    position: "absolute",
    height: 14,
    borderRadius: 7,
  },
  fakeTheirs: {
    left: 6,
    top: 52,
    width: 42,
    backgroundColor: colors.card,
  },
  fakeMine: {
    right: 6,
    top: 74,
    width: 36,
    backgroundColor: colors.accent,
  },
  tick: {
    position: "absolute",
    right: 5,
    top: 5,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  thumbLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "700",
  },
  thumbLabelOn: {
    color: colors.accent,
    fontWeight: "900",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  action: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderColor: colors.border,
    borderWidth: 1.5,
  },
  actionOn: {
    borderColor: colors.accent,
  },
  actionText: {
    color: colors.accent,
    fontWeight: "800",
    fontSize: fontSize.sm,
  },
  muted: {
    color: colors.textMuted,
  },
  hint: {
    color: colors.textMuted,
    fontSize: 11,
  },
});
