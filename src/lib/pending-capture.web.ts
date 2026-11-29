// Web: the browser never closes the page for the camera, so there's nothing
// to recover (same functions as pending-capture.ts, doing nothing).
export type CaptureKind = "photo" | "video" | "snap";
export type PendingCapture = { conversationId: string; kind: CaptureKind; at: number };

export function savePendingCapture(_conversationId: string, _kind: CaptureKind) {}
export function readPendingCapture(): PendingCapture | null {
  return null;
}
export function clearPendingCapture() {}
