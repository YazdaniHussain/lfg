import { useHeaderHeight } from "expo-router/react-navigation";
import type { ReactNode } from "react";
import { KeyboardAvoidingView, ScrollView, StyleSheet } from "react-native";

import { colors, spacing } from "@/constants/theme";

// Wrapper for screens with text boxes. When the keyboard opens,
// KeyboardAvoidingView shrinks the screen by the keyboard's height, so the
// ScrollView inside can scroll the box you're typing in into view.
export function FormScreen({ children }: { children: ReactNode }) {
  // The top bar sits above this screen; tell the keyboard maths about it.
  const headerHeight = useHeaderHeight();

  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding" keyboardVerticalOffset={headerHeight}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled" // a tap on a button works even while the keyboard is open
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.xl,
    paddingBottom: spacing.xxl * 2, // room to scroll the last box above the keyboard
    gap: spacing.lg,
  },
});
