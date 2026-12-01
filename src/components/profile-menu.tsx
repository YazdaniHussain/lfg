import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useHeaderHeight } from "expo-router/react-navigation";
import type { ComponentProps } from "react";
import { ActivityIndicator, Modal, Pressable, StyleSheet, Switch, Text, View } from "react-native";
import Animated, { Easing, FadeInDown } from "react-native-reanimated";

import { colors, fontSize, radius, spacing } from "@/constants/theme";

type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];

type Props = {
  open: boolean;
  onClose: () => void;
  isOwner: boolean;
  isPrivate: boolean;
  savingPrivacy: boolean;
  signingOut: boolean;
  onEditProfile: () => void;
  onViewProfile: () => void;
  onStatsSticker: () => void;
  onTogglePrivate: (isPrivate: boolean) => void;
  onSignOut: () => void;
  onSwitchAccount: () => void;
  onAppIcon: () => void;
  onChatSettings: () => void;
  onBlocked: () => void;
  onStoryArchive: () => void;
};

// The ☰ menu on the Profile tab: drops down under the top bar on the right.
// Edit profile, View my profile, Stats sticker, Private account, Chat settings, App icon,
// Switch account, Log out.
export function ProfileMenu(props: Props) {
  const headerHeight = useHeaderHeight();
  const { open, onClose, isOwner } = props;

  // Close the menu, then do the action (so the next screen opens cleanly).
  const go = (action: () => void) => () => {
    onClose();
    action();
  };

  return (
    <Modal visible={open} transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        {open ? (
          <Animated.View
            entering={FadeInDown.duration(180).easing(Easing.out(Easing.cubic))}
            style={[styles.menu, { top: headerHeight - 4 }]}
          >
            {/* Taps inside the menu don't close it. */}
            <Pressable>
              <Item icon="account-edit-outline" label="Edit profile" onPress={go(props.onEditProfile)} />
              <Item icon="account-eye-outline" label="View my profile" onPress={go(props.onViewProfile)} />
              {!isOwner ? (
                <>
                  <Item icon="star-four-points-outline" label="Stats sticker" onPress={go(props.onStatsSticker)} />
                  {/* Private account: switch right here, the menu stays open. */}
                  <View style={styles.item}>
                    <MaterialCommunityIcons name={props.isPrivate ? "lock-outline" : "lock-open-variant-outline"} size={20} color={colors.text} />
                    <View style={styles.flex1}>
                      <Text style={styles.itemText}>Private account</Text>
                      <Text style={styles.itemHint}>{props.isPrivate ? "Only your username shows" : "Anyone can see your profile"}</Text>
                    </View>
                    <Switch
                      value={props.isPrivate}
                      onValueChange={props.onTogglePrivate}
                      disabled={props.savingPrivacy}
                      trackColor={{ false: colors.border, true: colors.accent }}
                      thumbColor={colors.text}
                    />
                  </View>
                </>
              ) : null}
              <Item icon="message-cog-outline" label="Chat settings" onPress={go(props.onChatSettings)} />
              <Item icon="account-cancel-outline" label="Blocked accounts" onPress={go(props.onBlocked)} />
              <Item icon="archive-clock-outline" label="Story archive" onPress={go(props.onStoryArchive)} />
              <Item icon="palette-swatch-outline" label="App icon" onPress={go(props.onAppIcon)} />
              <Item icon="account-switch-outline" label="Switch account" onPress={go(props.onSwitchAccount)} />
              <Item icon="logout" label="Log out" danger busy={props.signingOut} onPress={props.onSignOut} />
            </Pressable>
          </Animated.View>
        ) : null}
      </Pressable>
    </Modal>
  );
}

function Item(props: { icon: IconName; label: string; onPress: () => void; danger?: boolean; busy?: boolean }) {
  const { icon, label, onPress, danger, busy } = props;
  return (
    <Pressable onPress={onPress} disabled={busy} style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}>
      {busy ? (
        <ActivityIndicator size="small" color={colors.danger} />
      ) : (
        <MaterialCommunityIcons name={icon} size={20} color={danger ? colors.danger : colors.text} />
      )}
      <Text style={[styles.itemText, danger && styles.danger]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  menu: {
    position: "absolute",
    right: spacing.md,
    width: 270,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 12,
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
  },
  itemPressed: {
    backgroundColor: colors.border,
  },
  flex1: {
    flex: 1,
  },
  itemText: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "700",
  },
  itemHint: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  danger: {
    color: colors.danger,
  },
});
