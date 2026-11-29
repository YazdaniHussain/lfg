// Web version of theme-store.ts: the browser's localStorage (synchronous).
const KEY = "lfg.app-icon";

export function readIconIdSync(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null; // private window / blocked storage: the default
  }
}

export function writeIconIdSync(id: string): void {
  try {
    window.localStorage.setItem(KEY, id);
  } catch {
    // can't save: the choice lasts until the page reloads
  }
}
