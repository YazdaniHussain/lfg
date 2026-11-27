import { Image } from "expo-image";
import { StyleSheet, Text, View } from "react-native";

import { colors } from "@/constants/theme";
import { mediaUrl } from "@/lib/turfs";

type Props = {
  path: string | null; // avatar in the media bucket, or null
  name: string; // first letter is shown when there's no photo
  size: number;
};

// Round profile picture, or a lime circle with the first letter.
export function Avatar({ path, name, size }: Props) {
  const circle = { width: size, height: size, borderRadius: size / 2 };
  if (path) {
    return <Image source={{ uri: mediaUrl(path) }} style={circle} contentFit="cover" transition={200} />;
  }
  return (
    <View style={[styles.fallback, circle]}>
      <Text style={[styles.letter, { fontSize: size * 0.42 }]}>{(name || "?").charAt(0).toUpperCase()}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: {
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  letter: {
    color: colors.onAccent,
    fontWeight: "900",
  },
});
