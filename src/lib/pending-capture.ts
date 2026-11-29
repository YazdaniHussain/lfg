// Android can close the app while the camera / gallery is open (to free
// memory). When that happens the app starts again from scratch. Before
// opening the camera we note which chat it was for; on the restart the app
// skips the intro, reopens that chat and picks up the photo
// (ImagePicker.getPendingResultAsync). Read synchronously at startup.
import Storage from "expo-sqlite/kv-store";

const KEY = "lfg.pending-capture";
const FRESH_MS = 10 * 60 * 1000; // older than 10 minutes = forget it

export type CaptureKind = "photo" | "video" | "snap";
export type PendingCapture = { conversationId: string; kind: CaptureKind; at: number };

export function savePendingCapture(conversationId: string, kind: CaptureKind) {
  try {
    Storage.setItemSync(KEY, JSON.stringify({ conversationId, kind, at: Date.now() }));
  } catch {
    // can't save: nothing to recover later, that's all
  }
}

export function readPendingCapture(): PendingCapture | null {
  try {
    const raw = Storage.getItemSync(KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as PendingCapture;
    return Date.now() - p.at < FRESH_MS ? p : null;
  } catch {
    return null;
  }
}

export function clearPendingCapture() {
  try {
    Storage.removeItemSync(KEY);
  } catch {
    // nothing to clear
  }
}
