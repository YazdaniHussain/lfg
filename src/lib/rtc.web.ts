// WebRTC on the web: the browser has it built in.

import type { RtcApi } from "@/lib/rtc-types";

export const callsUnavailable: string | null =
  typeof window !== "undefined" && "RTCPeerConnection" in window && !!navigator.mediaDevices
    ? null
    : "This browser can't make calls. Try Chrome, Edge, Firefox or Safari.";

export function loadRtc(): Promise<RtcApi> {
  if (callsUnavailable) return Promise.reject(new Error(callsUnavailable));
  return Promise.resolve({
    createPeer: (config) => new RTCPeerConnection(config as RTCConfiguration) as unknown as ReturnType<RtcApi["createPeer"]>,
    getMedia: async (video) =>
      (await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: video ? { facingMode: "user", width: 640, height: 480 } : false,
      })) as unknown as Awaited<ReturnType<RtcApi["getMedia"]>>,
  });
}
