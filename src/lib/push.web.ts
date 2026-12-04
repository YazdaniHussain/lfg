// Web: no phone pushes (the in-app bell and banners still work).
export const pushPossible = () => false;
export async function registerForPush(): Promise<void> {}
export async function unregisterPush(): Promise<void> {}
export function listenForPushTaps(): () => void {
  return () => undefined;
}
