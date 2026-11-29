// The small part of WebRTC that calls use. Phones (react-native-webrtc) and
// browsers both provide these, so the call code is written once.

export type IceServer = { urls: string | string[]; username?: string; credential?: string };

export type RtcTrack = {
  kind: string; // "audio" | "video"
  enabled: boolean; // false = muted / camera off (the track stays connected)
  stop: () => void;
  _switchCamera?: () => void; // phones only: front <-> back
};

export type RtcStream = {
  getTracks: () => RtcTrack[];
  getAudioTracks: () => RtcTrack[];
  getVideoTracks: () => RtcTrack[];
  toURL?: () => string; // phones: what RTCView shows
};

export type SessionDescription = { type: string; sdp?: string };
export type IceCandidate = { candidate: string; sdpMid?: string | null; sdpMLineIndex?: number | null };

export type RtcPeer = {
  connectionState?: string;
  iceConnectionState?: string;
  addTrack: (track: RtcTrack, stream: RtcStream) => unknown;
  createOffer: () => Promise<SessionDescription>;
  createAnswer: () => Promise<SessionDescription>;
  setLocalDescription: (d: SessionDescription) => Promise<void>;
  setRemoteDescription: (d: SessionDescription) => Promise<void>;
  addIceCandidate: (c: IceCandidate) => Promise<void>;
  addEventListener: (type: string, listener: (event: never) => void) => void;
  close: () => void;
};

export type RtcApi = {
  createPeer: (config: { iceServers: IceServer[]; iceTransportPolicy?: "all" | "relay" }) => RtcPeer;
  getMedia: (video: boolean) => Promise<RtcStream>;
};
