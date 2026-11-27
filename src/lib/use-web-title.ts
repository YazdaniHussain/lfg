import { useEffect } from "react";
import { Platform } from "react-native";

const BRAND = "LFG";

// Browser tab title: the navigator sets it to each screen's name ("Turf",
// "Book", ...). This keeps the brand on it: "Turf · LFG", or just "LFG".
// Phones have no tab title, so it does nothing there.
export function useWebTitle() {
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;

    const brand = () => {
      const title = document.title.trim();
      if (title === BRAND || title.endsWith(` · ${BRAND}`)) return; // already done
      document.title = !title || title === "index" || title === "Home" ? BRAND : `${title} · ${BRAND}`;
    };

    brand();
    // Re-apply whenever the navigator changes the title.
    const observer = new MutationObserver(brand);
    observer.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => observer.disconnect();
  }, []);
}
