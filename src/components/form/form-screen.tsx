import { useHeaderHeight } from "expo-router/react-navigation";
import type { ReactNode } from "react";
import { KeyboardAvoidingView, ScrollView, StyleSheet, type StyleProp, type ViewStyle } from "react-native";

import { colors, spacing } from "@/constants/theme";

type Props = {
  children: ReactNode;
  contentStyle?: StyleProp<ViewStyle>; // a screen's own padding / gaps (default: the form layout)
};

// Wrapper for screens with text boxes. When the keyboard opens,
// KeyboardAvoidingView shrinks the screen by the keyboard's height, so the
// ScrollView inside can scroll the box you're typing in into view.
// behavior="padding" on BOTH phones: an iPhone-only setting leaves Android's
// keyboard covering the box.
export function FormScreen({ children, contentStyle }: Props) {
  // The top bar sits above this screen; tell the keyboard maths about it.
  const headerHeight = useHeaderHeight();

  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding" keyboardVerticalOffset={headerHeight}>
      <ScrollView
        contentContainerStyle={[contentStyle ?? styles.content, styles.roomBelow]}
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
    gap: spacing.lg,
  },
  roomBelow: {
    paddingBottom: spacing.xxl * 2, // room to scroll the last box above the keyboard
  },
});
