// "App icon": 15 LFG logos to choose from (☰ -> App icon). The icon also
// picks the app's THEME (constants/themes.ts): the 9 Gen Z icons have their
// own, the rest use Classic.
//
// The choice is a device preference (like dark mode), saved on this phone /
// browser in a store that can be read instantly at startup (theme-store.ts),
// because the colours must be known before any screen is drawn. Applying a
// new icon saves it and restarts the app, so everything (even the loading
// intro) comes back in the new theme. It is also used as the web tab icon
// and on the Welcome screen. In the installable app the home-screen icon
// changes too (expo-alternate-app-icons, set up in app.json); Expo Go and
// the web keep their own icon.

import { Asset } from "expo-asset";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import * as Updates from "expo-updates";
import { DevSettings, Platform } from "react-native";

import { readIconIdSync, writeIconIdSync } from "@/lib/theme-store";

export type AppIcon = {
  id: string;
  name: string;
  style: string;
  image: number; // a bundled image (what require() gives)
};

// The full-size (1024 px) originals live in design/app-icons/ for app builds.
export const APP_ICONS: AppIcon[] = [
  { id: "chrome-grid", name: "Chrome Grid", style: "Liquid chrome · acid grid", image: require("@/assets/app-icons/chrome-grid.jpg") },
  { id: "aura-pitch", name: "Aura Pitch", style: "Soft aura", image: require("@/assets/app-icons/aura-pitch.jpg") },
  { id: "chrome", name: "Chrome", style: "Y2K liquid chrome", image: require("@/assets/app-icons/chrome.jpg") },
  { id: "acid", name: "Acid", style: "Acid grid", image: require("@/assets/app-icons/acid.jpg") },
  { id: "sticker", name: "Sticker", style: "Neo-brutalist", image: require("@/assets/app-icons/sticker.jpg") },
  { id: "aura", name: "Aura", style: "Soft aura gradient", image: require("@/assets/app-icons/aura.jpg") },
  { id: "swiss", name: "Swiss", style: "International style", image: require("@/assets/app-icons/swiss.jpg") },
  { id: "sort", name: "Sort", style: "Pixel sort", image: require("@/assets/app-icons/sort.jpg") },
  { id: "8bit", name: "8-Bit", style: "256 colours", image: require("@/assets/app-icons/8bit.jpg") },
  { id: "arc", name: "Arc", style: "Wordmark", image: require("@/assets/app-icons/arc.jpg") },
  { id: "rise", name: "Rise", style: "Ball trail", image: require("@/assets/app-icons/rise.jpg") },
  { id: "pin-pitch", name: "Pin Pitch", style: "Map pin", image: require("@/assets/app-icons/pin-pitch.jpg") },
  { id: "split", name: "Split", style: "Shared ball", image: require("@/assets/app-icons/split.jpg") },
  { id: "block", name: "Block", style: "Bold tile", image: require("@/assets/app-icons/block.jpg") },
  { id: "open-spot", name: "Open Spot", style: "Turf from above", image: require("@/assets/app-icons/open-spot.jpg") },
];

const DEFAULT_ID = "chrome-grid";

const byId = (id: string | null) => APP_ICONS.find((i) => i.id === id) ?? APP_ICONS[0];

type AppIconContextValue = { icon: AppIcon; apply: (id: string) => void };
const AppIconContext = createContext<AppIconContextValue>({ icon: byId(DEFAULT_ID), apply: () => {} });

// Restart the app so every screen is drawn again in the new theme.
function restartApp() {
  if (Platform.OS === "web") window.location.reload();
  else if (__DEV__) DevSettings.reload(); // Expo Go / development
  else Updates.reloadAsync().catch(() => DevSettings.reload()); // the installed app
}

// The home-screen icon's name in app.json ("chrome-grid" -> "ChromeGrid").
const homeIconName = (id: string) => (id === "8bit" ? "EightBit" : id.replace(/(^|-)(\w)/g, (_, __, c: string) => c.toUpperCase()));

// Change the home-screen icon (installed app only; Expo Go has no such module).
async function setHomeIcon(id: string) {
  if (Platform.OS === "web") return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const icons = require("expo-alternate-app-icons") as typeof import("expo-alternate-app-icons");
    if (icons.supportsAlternateIcons) await icons.setAlternateAppIcon(homeIconName(id));
  } catch {
    // Expo Go / not supported: only the theme changes
  }
}

export function AppIconProvider({ children }: { children: ReactNode }) {
  const [id] = useState<string>(() => readIconIdSync() ?? DEFAULT_ID);
  const icon = byId(id);

  // Web: the browser tab icon follows the choice.
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const uri = Asset.fromModule(icon.image).uri;
    let link = document.querySelector<HTMLLinkElement>("link[rel='icon']");
    if (!link) {
      link = document.createElement("link");
      link.rel = "icon";
      document.head.appendChild(link);
    }
    link.type = "image/jpeg";
    link.href = uri;
  }, [icon]);

  // Save the new icon (+ its theme) and restart in it.
  async function apply(next: string) {
    writeIconIdSync(next);
    await setHomeIcon(next);
    restartApp();
  }

  return <AppIconContext.Provider value={{ icon, apply }}>{children}</AppIconContext.Provider>;
}

export function useAppIcon() {
  return useContext(AppIconContext);
}
