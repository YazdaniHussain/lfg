import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";

import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { mediaUrl } from "@/lib/turfs";

export type ViewerPhoto = {
  path: string;
  caption: string; // "@arjun_7" or "at Tamarind Grove Turf"
  action?: { label: string; onPress: () => void }; // e.g. "Open turf"
};

// Full-screen photo on a dark backdrop. Tap anywhere outside to close.
export function PhotoViewer({ photo, onClose }: { photo: ViewerPhoto | null; onClose: () => void }) {
  return (
    <Modal visible={photo !== null} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        {photo ? (
          <>
            <Image source={{ uri: mediaUrl(photo.path) }} style={styles.image} contentFit="contain" transition={200} />
            <View style={styles.bottom}>
              <Text style={styles.caption} numberOfLines={1}>
                {photo.caption}
              </Text>
              {photo.action ? (
                <PressableScale
                  style={styles.action}
                  onPress={() => {
                    onClose();
                    photo.action?.onPress();
                  }}
                >
                  <Text style={styles.actionText}>{photo.action.label}</Text>
                </PressableScale>
              ) : null}
            </View>
          </>
        ) : null}
        <View style={styles.close}>
          <MaterialCommunityIcons name="close" size={28} color={colors.text} />
        </View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.92)",
    justifyContent: "center",
    padding: spacing.lg,
    gap: spacing.lg,
  },
  image: {
    width: "100%",
    height: "70%",
    borderRadius: radius.lg,
  },
  bottom: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  caption: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "800",
  },
  action: {
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  actionText: {
    color: colors.onAccent,
    fontSize: fontSize.md,
    fontWeight: "900",
  },
  close: {
    position: "absolute",
    top: spacing.xxl,
    right: spacing.lg,
  },
});
