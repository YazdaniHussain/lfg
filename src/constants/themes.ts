// The app's themes. The app icon you choose (☰ -> App icon) picks the theme:
// the 9 Gen Z icons each have their own, the other 6 use Classic.
// A theme = colours + corner shapes. Every screen reads them through
// constants/theme.ts, so nothing else needs to know which theme is on.
//
// Rule for light themes: `accent` is also used as a TEXT colour (links,
// numbers, icons), so it must be dark enough to read on the background.

export type ThemeColors = {
  background: string; // page background
  card: string; // cards sit on the background
  border: string;
  accent: string; // the one bright colour (buttons, highlights, active tab)
  onAccent: string; // text placed on top of the accent
  text: string;
  textMuted: string;
  danger: string;
  dangerSurface: string; // background of error boxes
  accentSurface: string; // a card with a hint of the accent (focused inputs, selected)
};

export type ThemeRadius = { sm: number; md: number; lg: number; pill: number };

export type Theme = {
  id: string;
  name: string;
  light: boolean; // light background: dark status bar, light map
  colors: ThemeColors;
  radius: ThemeRadius;
};

const ROUND: ThemeRadius = { sm: 8, md: 14, lg: 20, pill: 999 };
const SOFT: ThemeRadius = { sm: 12, md: 18, lg: 28, pill: 999 };
const SHARP: ThemeRadius = { sm: 2, md: 4, lg: 6, pill: 6 };
const SQUARE: ThemeRadius = { sm: 0, md: 2, lg: 2, pill: 2 };

export const THEMES: Record<string, Theme> = {
  classic: {
    id: "classic",
    name: "Classic",
    light: false,
    radius: ROUND,
    colors: {
      background: "#0B0B0B",
      card: "#161616",
      border: "#262626",
      accent: "#C6FF00",
      onAccent: "#0B0B0B",
      text: "#FFFFFF",
      textMuted: "#8A8A8A",
      danger: "#FF5C5C",
      dangerSurface: "#2A1212",
      accentSurface: "#1A1F0D",
    },
  },
  "chrome-grid": {
    id: "chrome-grid",
    name: "Chrome Grid",
    light: false,
    radius: ROUND,
    colors: {
      background: "#050607",
      card: "#111317",
      border: "#2C3138", // a silver edge
      accent: "#C6FF00",
      onAccent: "#050607",
      text: "#FFFFFF",
      textMuted: "#9AA3AE",
      danger: "#FF5C5C",
      dangerSurface: "#2A1212",
      accentSurface: "#161D07",
    },
  },
  "aura-pitch": {
    id: "aura-pitch",
    name: "Aura Pitch",
    light: true,
    radius: SOFT,
    colors: {
      background: "#F3F5F2",
      card: "#FFFFFF",
      border: "#DCE3DB",
      accent: "#1E8E5A", // deep pitch green
      onAccent: "#FFFFFF",
      text: "#0F1713",
      textMuted: "#5F6B65",
      danger: "#D93636",
      dangerSurface: "#FCE8E8",
      accentSurface: "#E2F3E9",
    },
  },
  chrome: {
    id: "chrome",
    name: "Chrome",
    light: false,
    radius: ROUND,
    colors: {
      background: "#0A0B0E",
      card: "#16181D",
      border: "#363C46",
      accent: "#E4E9F0", // liquid silver
      onAccent: "#0A0B0E",
      text: "#FFFFFF",
      textMuted: "#9AA3AE",
      danger: "#FF6B6B",
      dangerSurface: "#2A1414",
      accentSurface: "#1F232A",
    },
  },
  acid: {
    id: "acid",
    name: "Acid",
    light: false,
    radius: SHARP,
    colors: {
      background: "#000000",
      card: "#070A02",
      border: "#3D5200",
      accent: "#C6FF00",
      onAccent: "#000000",
      text: "#F4FFD6",
      textMuted: "#8FA36A",
      danger: "#FF5C5C",
      dangerSurface: "#2A1212",
      accentSurface: "#141C00",
    },
  },
  sticker: {
    id: "sticker",
    name: "Sticker",
    light: true,
    radius: { sm: 6, md: 10, lg: 14, pill: 999 },
    colors: {
      background: "#FFF6DE", // cream paper
      card: "#FFFFFF",
      border: "#0B0B0B", // bold black outlines
      accent: "#E0168F", // hot pink
      onAccent: "#FFFFFF",
      text: "#0B0B0B",
      textMuted: "#5A554B",
      danger: "#D9262E",
      dangerSurface: "#FFE1E1",
      accentSurface: "#FFE1F2",
    },
  },
  aura: {
    id: "aura",
    name: "Aura",
    light: false,
    radius: SOFT,
    colors: {
      background: "#110D18",
      card: "#1C1626",
      border: "#2F2640",
      accent: "#B79CFF", // lilac
      onAccent: "#110D18",
      text: "#FFFFFF",
      textMuted: "#A49BB5",
      danger: "#FF7A8A",
      dangerSurface: "#2B1420",
      accentSurface: "#241B36",
    },
  },
  swiss: {
    id: "swiss",
    name: "Swiss",
    light: true,
    radius: SQUARE,
    colors: {
      background: "#F2F1EC",
      card: "#FFFFFF",
      border: "#D3D1C8",
      accent: "#111111", // black buttons, black highlights
      onAccent: "#F2F1EC",
      text: "#111111",
      textMuted: "#6B6A64",
      danger: "#D7261E",
      dangerSurface: "#FBE3E1",
      accentSurface: "#E6E5DE",
    },
  },
  sort: {
    id: "sort",
    name: "Sort",
    light: false,
    radius: SHARP,
    colors: {
      background: "#050505",
      card: "#111111",
      border: "#4A1442", // a pink glitch edge
      accent: "#C6FF00",
      onAccent: "#050505",
      text: "#FFFFFF",
      textMuted: "#8A8A8A",
      danger: "#FF4FD8",
      dangerSurface: "#2A0F26",
      accentSurface: "#1A1F0D",
    },
  },
  "8bit": {
    id: "8bit",
    name: "8-Bit",
    light: false,
    radius: SQUARE,
    colors: {
      background: "#120A24",
      card: "#1C0F3A",
      border: "#4A2380",
      accent: "#C6FF00",
      onAccent: "#120A24",
      text: "#FFFFFF",
      textMuted: "#B58CFF",
      danger: "#FF4FD8",
      dangerSurface: "#2D0F3A",
      accentSurface: "#251247",
    },
  },
};

// Which theme an app icon brings. Icons without their own theme use Classic.
export function themeForIcon(iconId: string | null): Theme {
  return (iconId && THEMES[iconId]) || (iconId ? THEMES.classic : THEMES["chrome-grid"]);
}
