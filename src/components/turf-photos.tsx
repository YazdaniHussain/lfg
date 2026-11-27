import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, FadeIn } from "react-native-reanimated";

import { SPORT_ICONS } from "@/constants/sports";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { mediaUrl, type Sport } from "@/lib/turfs";

const PHOTO_HEIGHT = 200;

export function TurfPhotos({ paths, sport }: { paths: string[]; sport: Sport }) {
  if (paths.length === 0) {
    // No photos: show the turf's sport icon big. The icon that zooms in from
    // the Home tile dissolves into this one, so the transition "lands" here.
    return (
      <View style={styles.placeholder}>
        <Animated.View entering={FadeIn.delay(150).duration(450).easing(Easing.out(Easing.cubic))}>
          <MaterialCommunityIcons name={SPORT_ICONS[sport]} size={110} color={colors.accent} />
        </Animated.View>
        <Text style={styles.placeholderText}>No photos yet</Text>
      </View>
    );
  }

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {paths.map((path) => (
        <Image key={path} source={{ uri: mediaUrl(path) }} style={styles.photo} contentFit="cover" />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  placeholder: {
    height: PHOTO_HEIGHT,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  placeholderText: {
    color: colors.textMuted,
    fontSize: fontSize.md,
  },
  row: {
    gap: spacing.sm,
  },
  photo: {
    width: 300,
    height: PHOTO_HEIGHT,
    borderRadius: radius.lg,
  },
});
