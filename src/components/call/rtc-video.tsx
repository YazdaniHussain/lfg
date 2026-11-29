import { lazy, Suspense } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import type { RtcStream } from "@/lib/rtc-types";

// react-native-webrtc's RTCView, loaded only when a video is first shown
// (a call is on, so we're in the LFG app, never in Expo Go).
const RTCView = lazy(() => import("react-native-webrtc").then((m) => ({ default: m.RTCView })));

// A live video (phones).
export function RtcVideo({ stream, mirror, style, onTop }: { stream: RtcStream; mirror?: boolean; style?: StyleProp<ViewStyle>; onTop?: boolean }) {
  if (!stream.toURL) return <View style={style} />;
  return (
    <Suspense fallback={<View style={[styles.fill, style]} />}>
      <RTCView streamURL={stream.toURL()} objectFit="cover" mirror={mirror} zOrder={onTop ? 1 : 0} style={[styles.fill, style]} />
    </Suspense>
  );
}

// Phones play the other person's voice by themselves.
export function RemoteAudio(_props: { stream: RtcStream }) {
  return null;
}

const styles = StyleSheet.create({
  fill: {
    backgroundColor: "#000000",
  },
});
