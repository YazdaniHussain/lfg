import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRef, useState, type ComponentProps } from "react";
import { Modal, Pressable, StyleSheet, Text, View, useWindowDimensions, type HostInstance } from "react-native";
import Animated, { Easing, FadeIn } from "react-native-reanimated";

import { colors, fontSize, radius, spacing } from "@/constants/theme";

type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];

export type MenuItem = {
  label: string; // "Delete review"
  icon: IconName;
  confirm: string; // asked before doing it: "Delete your review?"
  confirmLabel?: string; // the red button's word (default "Delete"), e.g. "Withdraw"
  onPress: () => Promise<void>;
};

const MENU_W = 220;

// The small "⋯" button (top right of a post / review / photo). Tapping it opens
// a little menu just under it; picking an item asks "Delete ...?" in the same
// menu before doing anything. Tap outside to close.
export function MoreMenu({ items, color = colors.textMuted }: { items: MenuItem[]; color?: string }) {
  const buttonRef = useRef<View & HostInstance>(null);
  const { width: screenW } = useWindowDimensions();
  const [at, setAt] = useState<{ x: number; y: number } | null>(null); // where the menu opens (null = closed)
  const [asking, setAsking] = useState<MenuItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function open() {
    // Measure where the ⋯ is on screen so the menu appears right under it.
    buttonRef.current?.measureInWindow((x, y, w, h) => {
      setAt({ x: Math.min(Math.max(spacing.sm, x + w - MENU_W), screenW - MENU_W - spacing.sm), y: y + h + 4 });
    });
  }

  function close() {
    if (busy) return;
    setAt(null);
    setAsking(null);
    setError(null);
  }

  async function run(item: MenuItem) {
    setBusy(true);
    setError(null);
    try {
      await item.onPress();
      setBusy(false);
      setAt(null);
      setAsking(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setBusy(false);
    }
  }

  return (
    <>
      <Pressable ref={buttonRef} onPress={open} hitSlop={10} accessibilityLabel="More options" style={styles.dots}>
        <MaterialCommunityIcons name="dots-horizontal" size={22} color={color} />
      </Pressable>

      {/* statusBarTranslucent: on Android the pop-up starts at the very top of the screen,
          the same place measureInWindow counts from, so the menu lines up with the ⋯. */}
      <Modal visible={at !== null} transparent animationType="none" statusBarTranslucent onRequestClose={close}>
        <Pressable style={styles.backdrop} onPress={close}>
          {at ? (
            <Animated.View
              entering={FadeIn.duration(150).easing(Easing.out(Easing.cubic))}
              style={[styles.menu, { left: at.x, top: at.y }]}
            >
              {/* Stop taps inside the menu from closing it. */}
              <Pressable>
                {asking ? (
                  <View style={styles.confirmBox}>
                    <Text style={styles.confirmText}>{asking.confirm}</Text>
                    <View style={styles.confirmRow}>
                      <Pressable style={styles.confirmButton} onPress={() => setAsking(null)} disabled={busy}>
                        <Text style={styles.cancelText}>Cancel</Text>
                      </Pressable>
                      <Pressable
                        style={[styles.confirmButton, styles.deleteButton]}
                        onPress={() => run(asking)}
                        disabled={busy}
                      >
                        <Text style={styles.deleteText}>{busy ? "..." : (asking.confirmLabel ?? "Delete")}</Text>
                      </Pressable>
                    </View>
                    {error ? <Text style={styles.error}>{error}</Text> : null}
                  </View>
                ) : (
                  items.map((item, i) => (
                    <Pressable
                      key={item.label}
                      onPress={() => setAsking(item)}
                      style={({ pressed }) => [styles.item, i > 0 && styles.itemBorder, pressed && styles.itemPressed]}
                    >
                      <MaterialCommunityIcons name={item.icon} size={18} color={colors.danger} />
                      <Text style={styles.itemText}>{item.label}</Text>
                    </Pressable>
                  ))
                )}
              </Pressable>
            </Animated.View>
          ) : null}
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  dots: {
    padding: 2,
  },
  backdrop: {
    flex: 1,
  },
  menu: {
    position: "absolute",
    width: MENU_W,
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
    gap: spacing.sm,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
  },
  itemBorder: {
    borderTopColor: colors.border,
    borderTopWidth: 1,
  },
  itemPressed: {
    backgroundColor: colors.border,
  },
  itemText: {
    color: colors.danger,
    fontSize: fontSize.md,
    fontWeight: "700",
  },
  confirmBox: {
    padding: spacing.md,
    gap: spacing.md,
  },
  confirmText: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "700",
  },
  confirmRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  confirmButton: {
    flex: 1,
    alignItems: "center",
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.border,
  },
  deleteButton: {
    backgroundColor: colors.danger,
  },
  cancelText: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: "800",
  },
  deleteText: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontWeight: "900",
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.sm,
  },
});
