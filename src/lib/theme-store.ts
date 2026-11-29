// The chosen app icon (which also picks the app's theme), stored where it can
// be read INSTANTLY when the app starts: the colours have to be known before
// any screen is drawn (styles are created when the files load).
// Phones: expo-sqlite's small key-value store (it has synchronous reads).
// The web version (theme-store.web.ts) uses the browser's localStorage.
import Storage from "expo-sqlite/kv-store";

const KEY = "lfg.app-icon";

export function readIconIdSync(): string | null {
  try {
    return Storage.getItemSync(KEY);
  } catch {
    return null; // storage not available: the default icon + theme
  }
}

export function writeIconIdSync(id: string): void {
  try {
    Storage.setItemSync(KEY, id);
  } catch {
    // can't save on this device: the choice lasts until the app restarts
  }
}
