import { Platform } from "react-native";

// Font for every text drawn inside a sticker SVG. Phones use their own
// system font automatically; browsers would fall back to a serif font (Times),
// so on web we name a clean sans-serif stack.
export const STICKER_FONT: string | undefined =
  Platform.OS === "web" ? 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif' : undefined;
