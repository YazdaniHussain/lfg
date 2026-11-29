import { View, type StyleProp, type ViewStyle } from "react-native";

import type { RtcStream } from "@/lib/rtc-types";

// A live video (web): a <video> element showing the stream. My own preview
// is muted (no echo) and mirrored like a selfie camera.
export function RtcVideo({ stream, mirror, style }: { stream: RtcStream; mirror?: boolean; style?: StyleProp<ViewStyle>; onTop?: boolean }) {
  return (
    <View style={style}>
      <video
        ref={(el) => {
          if (el && el.srcObject !== (stream as unknown as MediaStream)) el.srcObject = stream as unknown as MediaStream;
        }}
        autoPlay
        playsInline
        muted={mirror}
        style={{ width: "100%", height: "100%", objectFit: "cover", transform: mirror ? "scaleX(-1)" : undefined, background: "#000" }}
      />
    </View>
  );
}

// Voice calls on the web: an invisible <audio> plays the other person.
export function RemoteAudio({ stream }: { stream: RtcStream }) {
  return (
    <audio
      ref={(el) => {
        if (el && el.srcObject !== (stream as unknown as MediaStream)) el.srcObject = stream as unknown as MediaStream;
      }}
      autoPlay
    />
  );
}
