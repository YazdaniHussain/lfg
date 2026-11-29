// "App icon": 15 LFG logos to choose from (☰ -> App icon).
//
// The choice is a device preference (like dark mode), saved on this phone /
// browser with AsyncStorage. It is used:
//   - on the web: as the browser tab icon (favicon), switched straight away
//   - in the app: on the Welcome screen and in the picker
// Changing the real home-screen icon needs the installable app (an EAS
// build with alternate icons); Expo Go always shows its own icon.

import AsyncStorage from "@react-native-async-storage/async-storage";
import { Asset } from "expo-asset";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Platform } from "react-native";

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
const KEY = "lfg.app-icon";

const byId = (id: string | null) => APP_ICONS.find((i) => i.id === id) ?? APP_ICONS[0];

type AppIconContextValue = { icon: AppIcon; choose: (id: string) => void };
const AppIconContext = createContext<AppIconContextValue>({ icon: byId(DEFAULT_ID), choose: () => {} });

export function AppIconProvider({ children }: { children: ReactNode }) {
  const [id, setId] = useState<string>(DEFAULT_ID);

  // Read the saved choice once.
  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((saved) => {
        if (saved) setId(saved);
      })
      .catch(() => {}); // storage blocked: keep the default
  }, []);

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

  function choose(next: string) {
    setId(next);
    AsyncStorage.setItem(KEY, next).catch(() => {});
  }

  return <AppIconContext.Provider value={{ icon, choose }}>{children}</AppIconContext.Provider>;
}

export function useAppIcon() {
  return useContext(AppIconContext);
}
