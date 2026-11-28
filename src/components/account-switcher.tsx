import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, FadeIn, SlideInDown } from "react-native-reanimated";

import { Avatar } from "@/components/avatar";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { getSavedAccounts, switchToAccount, type SavedAccount } from "@/lib/accounts";
import { homeFor, useAuth } from "@/lib/auth";

type Props = {
  open: boolean;
  onClose: () => void;
};

// A sheet that slides up with every account logged in on this device.
// Tap one to switch instantly; "+ Add account" opens Login.
export function AccountSwitcher({ open, onClose }: Props) {
  const { session } = useAuth();
  const currentId = session?.user.id ?? null;
  const [accounts, setAccounts] = useState<SavedAccount[] | null>(null);
  const [switching, setSwitching] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    getSavedAccounts().then(setAccounts);
  }, [open]);

  async function pick(account: SavedAccount) {
    if (account.userId === currentId) {
      onClose();
      return;
    }
    setSwitching(account.userId);
    setError(null);
    try {
      await switchToAccount(account);
      onClose();
      router.replace(homeFor(account.role)); // the right home for that account
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't switch.");
      setAccounts(await getSavedAccounts()); // a dead account was removed
    } finally {
      setSwitching(null);
    }
  }

  function addAccount() {
    onClose();
    router.push("/login"); // the current account stays saved
  }

  return (
    <Modal visible={open} transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        {open ? (
          <Animated.View entering={SlideInDown.duration(260).easing(Easing.out(Easing.cubic))} style={styles.sheet}>
            <Pressable>
              <View style={styles.grabber} />
              <Text style={styles.title}>Switch account</Text>

              {!accounts ? (
                <ActivityIndicator color={colors.accent} style={styles.spinner} />
              ) : (
                accounts.map((a, i) => {
                  const current = a.userId === currentId;
                  return (
                    <Animated.View key={a.userId} entering={FadeIn.delay(i * 50).duration(200)}>
                      <Pressable
                        onPress={() => pick(a)}
                        disabled={switching !== null}
                        style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
                      >
                        <Avatar path={a.avatarPath} name={a.name} size={44} />
                        <View style={styles.flex1}>
                          <Text style={styles.name} numberOfLines={1}>
                            {a.role === "player" && a.username ? `@${a.username}` : a.name}
                          </Text>
                          <Text style={styles.sub} numberOfLines={1}>
                            {a.role === "owner" ? "Turf owner" : a.name} · {a.email}
                          </Text>
                        </View>
                        {switching === a.userId ? (
                          <ActivityIndicator size="small" color={colors.accent} />
                        ) : current ? (
                          <MaterialCommunityIcons name="check-circle" size={22} color={colors.accent} />
                        ) : null}
                      </Pressable>
                    </Animated.View>
                  );
                })
              )}

              {error ? <Text style={styles.error}>{error}</Text> : null}

              <Pressable onPress={addAccount} style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
                <View style={styles.addIcon}>
                  <MaterialCommunityIcons name="plus" size={22} color={colors.accent} />
                </View>
                <Text style={styles.addText}>Add account</Text>
              </Pressable>
              <Text style={styles.tip}>
                One email per account. Tip: Gmail aliases like you+owner@gmail.com all arrive in the same inbox.
              </Text>
            </Pressable>
          </Animated.View>
        ) : null}
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderColor: colors.border,
    borderWidth: 1,
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  grabber: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    marginBottom: spacing.md,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "900",
    textAlign: "center",
    marginBottom: spacing.md,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
  },
  rowPressed: {
    backgroundColor: colors.border,
  },
  flex1: {
    flex: 1,
  },
  name: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  sub: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  addIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    borderColor: colors.accent,
    borderWidth: 1,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
  },
  addText: {
    color: colors.accent,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  tip: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.sm,
  },
  spinner: {
    marginVertical: spacing.lg,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.sm,
    paddingHorizontal: spacing.sm,
  },
});
