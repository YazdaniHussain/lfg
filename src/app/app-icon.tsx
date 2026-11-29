import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useState } from "react";
import { Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, FadeIn, ZoomIn } from "react-native-reanimated";

import { Appear } from "@/components/appear";
import { PrimaryButton } from "@/components/form/primary-button";
import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { themeForIcon } from "@/constants/themes";
import { APP_ICONS, useAppIcon } from "@/lib/app-icon";
import { tapLight } from "@/lib/haptics";

// ☰ -> App icon: pick one of 15 LFG logos. Each logo brings a theme for the
// whole app. Tap to preview (the icon on a home screen + a mini screen in
// its theme), then Apply: the app restarts in the new theme.
export default function AppIconScreen() {
  const { icon, apply } = useAppIcon();
  const [pickedId, setPickedId] = useState(icon.id);
  const picked = APP_ICONS.find((i) => i.id === pickedId) ?? icon;
  const theme = themeForIcon(picked.id);
  const changed = picked.id !== icon.id;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Appear index={0} style={styles.preview}>
        {/* The icon on a pretend home screen. */}
        <View style={styles.homeRow}>
          {["#3B82F6", "#F97316", "#A855F7"].map((c) => (
            <View key={c} style={styles.slot}>
              <View style={[styles.fakeApp, { backgroundColor: c }]} />
              <View style={styles.fakeLabel} />
            </View>
          ))}
          <View style={styles.slot}>
            <Animated.View key={picked.id} entering={ZoomIn.duration(260).easing(Easing.out(Easing.cubic))}>
              <Image source={picked.image} style={styles.homeIcon} contentFit="cover" />
            </Animated.View>
            <Text style={styles.homeLabel}>LFG</Text>
          </View>
        </View>

        {/* A mini app screen drawn in the theme this icon brings. */}
        <Animated.View
          key={`theme-${theme.id}`}
          entering={FadeIn.duration(250)}
          style={[styles.mini, { backgroundColor: theme.colors.background, borderColor: theme.colors.border, borderRadius: theme.radius.lg }]}
        >
          <Text style={[styles.miniTitle, { color: theme.colors.accent }]}>LFG</Text>
          <View style={[styles.miniCard, { backgroundColor: theme.colors.card, borderColor: theme.colors.border, borderRadius: theme.radius.md }]}>
            <Text style={[styles.miniText, { color: theme.colors.text }]}>Red Soil Sports Park</Text>
            <Text style={[styles.miniMuted, { color: theme.colors.textMuted }]}>Tonight · 7 PM · 3 spots left</Text>
          </View>
          <View style={[styles.miniButton, { backgroundColor: theme.colors.accent, borderRadius: theme.radius.pill }]}>
            <Text style={[styles.miniButtonText, { color: theme.colors.onAccent }]}>Join game</Text>
          </View>
        </Animated.View>

        <Text style={styles.previewName}>
          {picked.name}
          <Text style={styles.previewStyle}> · {theme.name} theme</Text>
        </Text>
      </Appear>

      {changed ? (
        <Animated.View entering={FadeIn.duration(200)}>
          <PrimaryButton title={`Apply ${picked.name}`} onPress={() => apply(picked.id)} />
          <Text style={styles.note}>The app restarts in the {theme.name} theme, starting with the intro.</Text>
        </Animated.View>
      ) : (
        <Text style={styles.note}>
          {Platform.OS === "web"
            ? "In use. It's also your browser tab icon. Saved on this device."
            : "In use. Saved on this phone. The home-screen icon switches in the installable LFG app (Expo Go always shows its own icon)."}
        </Text>
      )}

      <View style={styles.grid}>
        {APP_ICONS.map((item, index) => {
          const selected = item.id === picked.id;
          const inUse = item.id === icon.id;
          return (
            <Appear key={item.id} index={Math.min(index, 8)} style={styles.cell}>
              <PressableScale
                onPress={() => {
                  tapLight();
                  setPickedId(item.id);
                }}
                style={[styles.tile, selected && styles.tileSelected]}
                accessibilityLabel={`Preview the ${item.name} icon`}
              >
                <Image source={item.image} style={styles.tileImage} contentFit="cover" transition={150} />
                {inUse ? (
                  <View style={styles.inUse}>
                    <MaterialCommunityIcons name="check" size={14} color={colors.onAccent} />
                  </View>
                ) : null}
                <Text style={[styles.tileName, selected && styles.tileNameSelected]} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={styles.tileStyle} numberOfLines={1}>
                  {themeForIcon(item.id).name} theme
                </Text>
              </PressableScale>
            </Appear>
          );
        })}
      </View>
    </ScrollView>
  );
}

const ICON = 60;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  preview: {
    backgroundColor: "#1B1530", // a "wallpaper" so the icons pop like on a phone
    borderRadius: radius.lg,
    borderColor: colors.border,
    borderWidth: 1,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.md,
    gap: spacing.md,
    alignItems: "center",
  },
  homeRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignSelf: "stretch",
  },
  slot: {
    alignItems: "center",
    gap: 6,
  },
  fakeApp: {
    width: ICON,
    height: ICON,
    borderRadius: ICON * 0.24,
    opacity: 0.35,
  },
  fakeLabel: {
    width: 34,
    height: 8,
    borderRadius: 4,
    backgroundColor: "rgba(255,255,255,0.25)",
    marginTop: 4,
  },
  homeIcon: {
    width: ICON,
    height: ICON,
    borderRadius: ICON * 0.24,
  },
  homeLabel: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "600",
  },
  mini: {
    alignSelf: "stretch",
    borderWidth: 1.5,
    padding: spacing.md,
    gap: spacing.sm,
  },
  miniTitle: {
    fontSize: fontSize.xl,
    fontWeight: "900",
  },
  miniCard: {
    borderWidth: 1,
    padding: spacing.sm,
    gap: 2,
  },
  miniText: {
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  miniMuted: {
    fontSize: fontSize.sm,
  },
  miniButton: {
    alignSelf: "flex-start",
    paddingVertical: 6,
    paddingHorizontal: spacing.lg,
  },
  miniButtonText: {
    fontSize: fontSize.sm,
    fontWeight: "900",
  },
  previewName: {
    color: "#FFFFFF",
    fontSize: fontSize.lg,
    fontWeight: "900",
  },
  previewStyle: {
    color: "#B9B2CC",
    fontSize: fontSize.sm,
    fontWeight: "600",
  },
  note: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    marginTop: spacing.xs,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  cell: {
    width: "31.5%",
  },
  tile: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1.5,
    borderRadius: radius.md,
    padding: spacing.sm,
    gap: 4,
  },
  tileSelected: {
    borderColor: colors.accent,
    backgroundColor: colors.accentSurface,
  },
  tileImage: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: radius.md,
  },
  inUse: {
    position: "absolute",
    top: spacing.sm + 4,
    right: spacing.sm + 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.accent,
    borderColor: colors.background,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  tileName: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: "800",
  },
  tileNameSelected: {
    color: colors.accent,
  },
  tileStyle: {
    color: colors.textMuted,
    fontSize: 11,
  },
});
