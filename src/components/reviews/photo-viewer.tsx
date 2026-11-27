import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";

import { MoreMenu } from "@/components/more-menu";
import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { mediaUrl } from "@/lib/turfs";

export type ViewerPhoto = {
  path: string;
  caption: string; // "@arjun_7" or "at Tamarind Grove Turf"
  action?: { label: string; onPress: () => void }; // e.g. "Open turf"
  onDelete?: () => Promise<void>; // only for YOUR photos: "⋯ -> Delete photo"
};

// Full-screen photo on a dark backdrop. Tap anywhere outside to close.
// Your own photos get a small "⋯" at the top right with "Delete photo".
export function PhotoViewer({ photo, onClose }: { photo: ViewerPhoto | null; onClose: () => void }) {
  return (
    <Modal visible={photo !== null} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <View style={styles.topBar}>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close">
            <MaterialCommunityIcons name="close" size={28} color={colors.text} />
          </Pressable>
          {photo?.onDelete ? (
            <MoreMenu
              color={colors.text}
              items={[
                {
                  label: "Delete photo",
                  icon: "trash-can-outline",
                  confirm: "Delete this photo? It goes from the turf page and your profile.",
                  onPress: async () => {
                    await photo.onDelete!();
                    onClose();
                  },
                },
              ]}
            />
          ) : null}
        </View>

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
  topBar: {
    position: "absolute",
    top: spacing.xxl,
    left: spacing.lg,
    right: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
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
});
