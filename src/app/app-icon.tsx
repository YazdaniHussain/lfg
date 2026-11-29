import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, FadeIn, ZoomIn } from "react-native-reanimated";

import { Appear } from "@/components/appear";
import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { APP_ICONS, useAppIcon } from "@/lib/app-icon";
import { tapLight } from "@/lib/haptics";

// ☰ -> App icon: pick one of 15 LFG logos. A live "home screen" preview at
// the top shows how it looks next to other apps.
export default function AppIconScreen() {
  const { icon, choose } = useAppIcon();

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {/* Preview: the chosen icon on a pretend home screen. */}
      <Appear index={0} style={styles.preview}>
        <View style={styles.homeRow}>
          {["#3B82F6", "#F97316", "#A855F7"].map((c) => (
            <View key={c} style={styles.slot}>
              <View style={[styles.fakeApp, { backgroundColor: c }]} />
              <View style={styles.fakeLabel} />
            </View>
          ))}
          <View style={styles.slot}>
            {/* key: a new choice pops in (calm, timed zoom). */}
            <Animated.View key={icon.id} entering={ZoomIn.duration(260).easing(Easing.out(Easing.cubic))}>
              <Image source={icon.image} style={styles.homeIcon} contentFit="cover" />
            </Animated.View>
            <Text style={styles.homeLabel}>LFG</Text>
          </View>
        </View>
        <Animated.Text key={`name-${icon.id}`} entering={FadeIn.duration(200)} style={styles.previewName}>
          {icon.name}
          <Text style={styles.previewStyle}> · {icon.style}</Text>
        </Animated.Text>
      </Appear>

      <Text style={styles.note}>
        {Platform.OS === "web"
          ? "Your browser tab shows it straight away. Saved on this device."
          : "Used on the Welcome screen and saved on this phone. The home-screen icon switches in the installable LFG app (Expo Go always shows its own icon)."}
      </Text>

      <View style={styles.grid}>
        {APP_ICONS.map((item, index) => {
          const selected = item.id === icon.id;
          return (
            <Appear key={item.id} index={Math.min(index, 8)} style={styles.cell}>
              <PressableScale
                onPress={() => {
                  tapLight();
                  choose(item.id);
                }}
                style={[styles.tile, selected && styles.tileSelected]}
                accessibilityLabel={`Use the ${item.name} icon`}
              >
                <Image source={item.image} style={styles.tileImage} contentFit="cover" transition={150} />
                {selected ? (
                  <Animated.View entering={ZoomIn.duration(200)} style={styles.check}>
                    <MaterialCommunityIcons name="check" size={14} color={colors.onAccent} />
                  </Animated.View>
                ) : null}
                <Text style={[styles.tileName, selected && styles.tileNameSelected]} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={styles.tileStyle} numberOfLines={1}>
                  {item.style}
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
    color: colors.text,
    fontSize: 12,
    fontWeight: "600",
  },
  previewName: {
    color: colors.accent,
    fontSize: fontSize.lg,
    fontWeight: "900",
  },
  previewStyle: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "600",
  },
  note: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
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
  check: {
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
