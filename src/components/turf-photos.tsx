import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { mediaUrl } from "@/lib/turfs";

const PHOTO_HEIGHT = 200;

export function TurfPhotos({ paths }: { paths: string[] }) {
  if (paths.length === 0) {
    return (
      <View style={styles.placeholder}>
        <MaterialCommunityIcons name="image-off-outline" size={40} color={colors.textMuted} />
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
