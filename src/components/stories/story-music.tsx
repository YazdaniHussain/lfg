import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { Image } from "expo-image";
import { createContext, useContext, useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { Easing, FadeIn, FadeInDown, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";

import { TONES } from "@/components/stories/story-stickers";
import { clipLength, type StickerItem, type StoryMusic } from "@/lib/story-layout";

// The story's song (StoryCanvas provides it) and how far into the 15-second
// clip it is (the screen playing the song provides that).
export const MusicContext = createContext<StoryMusic | null>(null);
export const MusicTimeContext = createContext(0);

// Plays a story's song: jumps to its clip, loops those 15 seconds, and
// returns the seconds into the clip (lyrics follow it).
export function useStoryMusic(music: StoryMusic | null | undefined, playing: boolean) {
  const player = useAudioPlayer(music ? { uri: music.audio } : null, { updateInterval: 250 });
  const status = useAudioPlayerStatus(player);
  const start = music?.start ?? 0;
  const len = music ? clipLength(music) : 0;
  const has = !!music;
  const t = status.currentTime - start;
  const outside = has && status.isLoaded && (t >= len || t < -1 || status.didJustFinish);
  useEffect(() => {
    if (outside) player.seekTo(start).catch(() => undefined);
  }, [outside, player, start]);
  useEffect(() => {
    if (!has) return;
    if (playing) player.play();
    else player.pause();
  }, [has, playing, player]);
  return has ? Math.max(0, Math.min(len, t)) : 0;
}

export function musicStickerSize(item: StickerItem, W: number) {
  switch (item.look) {
    case "cover":
      return { w: W * 0.5, h: W * 0.68 };
    case "float":
      return { w: W * 0.84, h: W * 0.46 };
    case "karaoke":
      return { w: W * 0.84, h: W * 0.34 };
    case "big":
      return { w: W * 0.86, h: W * 0.42 };
    default:
      return { w: W * 0.66, h: W * 0.13 }; // pill
  }
}

// Which lyric line is on now (-1 = before the first one).
export function lineAt(lines: StoryMusic["lyrics"], time: number) {
  let at = -1;
  lines.forEach((l, i) => {
    if (l.t <= time) at = i;
  });
  return at;
}

// Three little bars going up and down while the song plays.
function Bars({ color, size }: { color: string; size: number }) {
  return (
    <View style={[styles.bars, { height: size }]}>
      {[0, 1, 2].map((i) => (
        <Bar key={i} i={i} color={color} size={size} />
      ))}
    </View>
  );
}
function Bar({ i, color, size }: { i: number; color: string; size: number }) {
  const h = useSharedValue(0.3);
  useEffect(() => {
    h.set(withRepeat(withTiming(1, { duration: 420 + i * 130, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [h, i]);
  const st = useAnimatedStyle(() => ({ height: h.get() * size }));
  return <Animated.View style={[{ width: size / 4, backgroundColor: color, borderRadius: 2 }, st]} />;
}

// The music sticker in one of its looks.
export function MusicSticker({ item, W }: { item: StickerItem; W: number }) {
  const music = useContext(MusicContext);
  const time = useContext(MusicTimeContext);
  const t = TONES[item.tone] ?? TONES.dark;
  const k = W / 360;
  const { w, h } = musicStickerSize(item, W);
  const title = music?.title ?? item.text;
  const artist = music?.artist ?? "";
  const lines = music?.lyrics ?? [];
  const at = lineAt(lines, time);
  const shadow = { textShadowColor: "rgba(0,0,0,0.55)", textShadowRadius: 6 * k };

  if (item.look === "cover") {
    return (
      <View style={[styles.cover, { width: w, height: h, backgroundColor: t.card, padding: 10 * k, borderRadius: 18 * k }]}>
        {music?.cover ? (
          <Image source={{ uri: music.cover }} style={[styles.art, { borderRadius: 12 * k }]} contentFit="cover" />
        ) : (
          <View style={[styles.art, styles.center, { borderRadius: 12 * k, backgroundColor: t.accent }]}>
            <MaterialCommunityIcons name="music" size={60 * k} color={t.onAccent} />
          </View>
        )}
        <View style={[styles.row, { marginTop: 8 * k }]}>
          <View style={styles.flex1}>
            <Text numberOfLines={1} style={[styles.bold, { color: t.ink, fontSize: 15 * k }]}>
              {title}
            </Text>
            <Text numberOfLines={1} style={{ color: t.muted, fontSize: 12 * k, fontWeight: "600" }}>
              {artist}
            </Text>
          </View>
          <Bars color={t.accent} size={16 * k} />
        </View>
      </View>
    );
  }

  if (item.look === "float") {
    // the last three lines drift up: the newest bright, older ones fading
    const shown = at < 0 ? [] : lines.slice(Math.max(0, at - 2), at + 1);
    return (
      <View style={[styles.float, { width: w, height: h }]}>
        {shown.map((l, i) => (
          <Animated.Text
            key={`${at - shown.length + 1 + i}`}
            entering={FadeInDown.duration(380)}
            style={[
              styles.bold,
              shadow,
              { color: t.card, fontSize: 22 * k, textAlign: "center", opacity: i === shown.length - 1 ? 1 : 0.4 + i * 0.15 },
            ]}
          >
            {l.line}
          </Animated.Text>
        ))}
        {at < 0 ? <Text style={[styles.bold, shadow, { color: t.card, fontSize: 26 * k }]}>♪ {title}</Text> : null}
      </View>
    );
  }

  if (item.look === "karaoke") {
    // the line now on a highlight, the next one waiting under it
    const now = at >= 0 ? lines[at].line : `♪ ${title}`;
    const next = lines[at + 1]?.line;
    return (
      <View style={[styles.center, { width: w, height: h, gap: 8 * k }]}>
        <Animated.View key={at} entering={FadeIn.duration(260)} style={[styles.hl, { backgroundColor: t.card, borderRadius: 10 * k }]}>
          <Text style={[styles.bold, { color: t.ink, fontSize: 21 * k, textAlign: "center" }]}>{now}</Text>
        </Animated.View>
        {next ? (
          <Text style={[styles.bold, shadow, { color: "#FFFFFF", opacity: 0.65, fontSize: 15 * k, textAlign: "center" }]}>{next}</Text>
        ) : null}
      </View>
    );
  }

  if (item.look === "big") {
    // one big line; its words light up one by one as they're sung
    const line = at >= 0 ? lines[at] : null;
    const words = (line?.line ?? `♪ ${title}`).split(" ");
    const end = lines[at + 1]?.t ?? (line ? line.t + 3 : 0);
    const lit = line ? Math.ceil(((time - line.t) / Math.max(0.5, end - line.t)) * words.length) : words.length;
    return (
      <View style={[styles.center, { width: w, height: h }]}>
        <Text style={[styles.big, shadow, { fontSize: 34 * k, lineHeight: 38 * k }]}>
          {words.map((word, i) => (
            <Text key={i} style={{ color: t.card, opacity: i < lit ? 1 : 0.3 }}>
              {word}{" "}
            </Text>
          ))}
        </Text>
      </View>
    );
  }

  // pill: the song's name
  return (
    <View style={[styles.pill, { width: w, height: h, backgroundColor: t.card, borderRadius: h / 2, paddingHorizontal: 14 * k }]}>
      <MaterialCommunityIcons name="music" size={18 * k} color={t.accent} />
      <Text numberOfLines={1} style={[styles.flex1, styles.bold, { color: t.ink, fontSize: 14 * k }]}>
        {title}
        {artist ? <Text style={{ color: t.muted, fontWeight: "600" }}> · {artist}</Text> : null}
      </Text>
      <Bars color={t.accent} size={14 * k} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  center: { alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  bold: { fontWeight: "900" },
  big: { fontWeight: "900", textAlign: "center", textTransform: "uppercase" },
  cover: { overflow: "hidden" },
  art: { width: "100%", aspectRatio: 1 },
  float: { justifyContent: "flex-end", alignItems: "center", gap: 6 },
  hl: { paddingHorizontal: 12, paddingVertical: 6, maxWidth: "100%" },
  pill: { flexDirection: "row", alignItems: "center", gap: 8 },
  bars: { flexDirection: "row", alignItems: "flex-end", gap: 2 },
});
