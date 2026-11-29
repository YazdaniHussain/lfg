// One place for the app's look. Change a value here and every screen follows.

import { Platform, type TextStyle } from "react-native";

export const colors = {
  background: "#0B0B0B", // near-black page background
  card: "#161616", // cards sit slightly lighter than the page
  border: "#262626",
  accent: "#C6FF00", // the one bright lime accent
  onAccent: "#0B0B0B", // text placed on top of lime
  text: "#FFFFFF",
  textMuted: "#8A8A8A",
  danger: "#FF5C5C",
  dangerSurface: "#2A1212", // background of error boxes
  accentSurface: "#1A1F0D", // card colour with a hint of lime (focused inputs)
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const radius = {
  sm: 8,
  md: 14,
  lg: 20,
  pill: 999, // fully rounded ends
};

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
