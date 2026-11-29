// One place for the app's look. Change a value here and every screen follows.

import { Platform, type TextStyle } from "react-native";

import { themeForIcon } from "@/constants/themes";
import { readIconIdSync } from "@/lib/theme-store";

// The theme comes from the chosen app icon (☰ -> App icon), read at startup
// before any screen is drawn. Changing the icon restarts the app in the new
// theme (see lib/app-icon.tsx). The themes live in constants/themes.ts.
export const theme = themeForIcon(readIconIdSync());
export const colors = theme.colors;
export const isLightTheme = theme.light;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const radius = theme.radius; // sm / md / lg / pill (fully rounded ends in most themes)

export const fontSize = {
  sm: 12,
  md: 14,
  lg: 16,
  xl: 20,
  xxl: 28,
  hero: 96,
};

// Web only: hide the browser's own focus rectangle on text inputs (our inputs
// show focus with their lime border). Chromium draws its "auto" ring even at
// width 0, so the outline style itself has to be "none". Phones ignore it.
export const noFocusRing = (Platform.OS === "web" ? { outlineStyle: "none" } : {}) as unknown as TextStyle;
