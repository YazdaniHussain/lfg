// WebRTC on phones (react-native-webrtc). It's a native module: its code is
// only INSIDE the installable LFG app (APK), not inside Expo Go. So before
// using it we check that the module is really there; if not (Expo Go), the
// call buttons explain why instead of failing.
// (Web: rtc.web.ts uses the browser's own WebRTC.)

import Constants, { ExecutionEnvironment } from "expo-constants";
import { NativeModules, TurboModuleRegistry } from "react-native";

import type { RtcApi } from "@/lib/rtc-types";

// Is the WebRTC native code built into this app? (Asking the app itself is
// more reliable than guessing from "are we in Expo Go?".)
function hasWebRtc(): boolean {
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return false;
  try {
    return !!(TurboModuleRegistry.get("WebRTCModule") ?? NativeModules.WebRTCModule);
  } catch {
    return false;
  }
}

export const callsUnavailable: string | null = hasWebRtc()
  ? null
  : "Calls need the installable LFG app (APK) or the LFG website. Expo Go can't make live calls.";

let api: Promise<RtcApi> | null = null;

export function loadRtc(): Promise<RtcApi> {
  if (callsUnavailable) return Promise.reject(new Error(callsUnavailable));
  api ??= import("react-native-webrtc").then((w) => {
    return {
      createPeer: (config) => new w.RTCPeerConnection(config) as unknown as ReturnType<RtcApi["createPeer"]>,
      getMedia: async (video) =>
        (await w.mediaDevices.getUserMedia({
          audio: true,
          video: video ? { facingMode: "user", width: 640, height: 480, frameRate: 24 } : false,
        })) as unknown as Awaited<ReturnType<RtcApi["getMedia"]>>,
    };
  });
  return api;
}
