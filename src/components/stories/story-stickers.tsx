import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { createContext, useContext, useRef, useState, type ComponentProps } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { MusicSticker, musicStickerSize } from "@/components/stories/story-music";
import type { StickerItem, StickerKind, StickerTone } from "@/lib/story-layout";
import {
  countdownText,
  linkSite,
  type PollResult,
  type QuestionResult,
  type SliderResult,
  type StickerResults,
} from "@/lib/story-stickers";

type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];

// The sticker picker (editor).
export const STICKER_PICKS: { kind: StickerKind; icon: IconName; label: string }[] = [
  { kind: "music", icon: "music", label: "Music" },
  { kind: "mention", icon: "at", label: "Mention" },
  { kind: "location", icon: "map-marker", label: "Location" },
  { kind: "hashtag", icon: "pound", label: "Hashtag" },
  { kind: "link", icon: "link-variant", label: "Link" },
  { kind: "countdown", icon: "timer-outline", label: "Countdown" },
  { kind: "emoji", icon: "emoticon-happy-outline", label: "Emoji" },
  { kind: "slider", icon: "tune-variant", label: "Emoji slider" },
  { kind: "poll", icon: "poll", label: "Poll" },
  { kind: "question", icon: "help-circle-outline", label: "Questions" },
];

// Colour looks (tap "Colour" on a selected sticker to go round them).
export const TONES: Record<StickerTone, { card: string; ink: string; muted: string; accent: string; onAccent: string }> = {
  light: { card: "#FFFFFF", ink: "#111111", muted: "#6B6B6B", accent: "#7A5CFF", onAccent: "#FFFFFF" },
  dark: { card: "#16161A", ink: "#FFFFFF", muted: "#A0A0A8", accent: "#C6FF00", onAccent: "#0B0B0B" },
  lime: { card: "#C6FF00", ink: "#0B0B0B", muted: "#3D4A00", accent: "#0B0B0B", onAccent: "#C6FF00" },
  pink: { card: "#FF4FD8", ink: "#FFFFFF", muted: "#FFE3F7", accent: "#FFFFFF", onAccent: "#FF4FD8" },
};
export const TONE_ORDER: StickerTone[] = ["light", "dark", "lime", "pink"];

// How big a sticker is (before its own pinch-zoom), from the canvas width.
export function stickerSize(item: StickerItem, W: number) {
  switch (item.kind) {
    case "music":
      return musicStickerSize(item, W);
    case "emoji":
      return { w: W * 0.3, h: W * 0.3 };
    case "countdown":
      return { w: W * 0.72, h: W * 0.34 };
    case "slider":
      return { w: W * 0.72, h: W * 0.3 };
    case "poll":
      return { w: W * 0.74, h: W * (0.17 + 0.125 * (item.options?.length ?? 2)) };
    case "question":
      return { w: W * 0.74, h: W * 0.34 };
    default:
      return { w: W * 0.64, h: W * 0.13 }; // mention, location, hashtag, link
  }
}

// What a sticker can do while someone watches the story (the viewer provides
// it; in the editor and in thumbnails there is none, so stickers just show).
export type StickerLive = {
  mine: boolean; // my own story: I see results, I don't answer
  results: StickerResults;
  now: number;
  vote: (stickerId: string, choice: number) => void;
  slide: (stickerId: string, value: number) => void;
  ask: (item: StickerItem) => void; // open the answer box
  showAnswers: (item: StickerItem) => void; // owner: see the answers
  openLink: (url: string) => void;
};
export const StickerLiveContext = createContext<StickerLive | null>(null);

// One sticker. W = the canvas width (sizes follow it).
export function StickerView({ item, W }: { item: StickerItem; W: number }) {
  const live = useContext(StickerLiveContext);
  const [openedAt] = useState(() => Date.now()); // the editor has no clock; use when it opened
  const t = TONES[item.tone] ?? TONES.light;
  const k = W / 360; // text sizes follow the canvas
  const { w, h } = stickerSize(item, W);

  switch (item.kind) {
    case "music":
      return <MusicSticker item={item} W={W} />;
    case "emoji":
      return (
        <View style={[styles.center, { width: w, height: h }]}>
          <Text style={{ fontSize: 74 * k }}>{item.text || "🔥"}</Text>
        </View>
      );
    case "mention":
    case "hashtag":
    case "location":
    case "link": {
      const icon: IconName =
        item.kind === "mention" ? "at" : item.kind === "hashtag" ? "pound" : item.kind === "location" ? "map-marker" : "link-variant";
      const label = item.kind === "link" ? linkSite(item.text) : item.text.replace(/^[@#]/, "");
      const open = () => {
        if (!live) return;
        if (item.kind === "mention") router.push({ pathname: "/u/[username]", params: { username: item.text.replace(/^@/, "") } });
        else if (item.kind === "location" && item.turfId) router.push({ pathname: "/turf/[id]", params: { id: item.turfId } });
        else if (item.kind === "link") live.openLink(item.text);
      };
      return (
        <Pressable
          onPress={open}
          disabled={!live || item.kind === "hashtag"}
          style={[styles.pill, { width: w, height: h, backgroundColor: t.card, borderRadius: h / 2 }]}
        >
          <MaterialCommunityIcons name={icon} size={20 * k} color={t.accent} />
          <Text numberOfLines={1} style={[styles.pillText, { color: t.ink, fontSize: 17 * k }]}>
            {item.kind === "link" ? label : label.toUpperCase()}
          </Text>
        </Pressable>
      );
    }
    case "countdown": {
      const left = item.until ? countdownText(item.until, live?.now ?? openedAt) : null;
      return (
        <View style={[styles.card, { width: w, height: h, backgroundColor: t.card, padding: 12 * k }]}>
          <Text numberOfLines={1} style={[styles.cardTitle, { color: t.muted, fontSize: 13 * k }]}>
            {(item.text || "Countdown").toUpperCase()}
          </Text>
          <Text style={[styles.big, { color: t.ink, fontSize: 34 * k }]}>{left ?? "It's time! 🔥"}</Text>
          {item.until ? (
            <Text style={{ color: t.muted, fontSize: 12 * k, fontWeight: "700" }}>
              {new Date(item.until).toLocaleString("en-IN", {
                weekday: "short",
                day: "numeric",
                month: "short",
                hour: "numeric",
                minute: "2-digit",
              })}
            </Text>
          ) : null}
        </View>
      );
    }
    case "slider":
      return <SliderSticker item={item} w={w} h={h} k={k} live={live} />;
    case "poll":
      return <PollSticker item={item} w={w} h={h} k={k} live={live} />;
    case "question": {
      const res = live?.results[item.id] as QuestionResult | undefined;
      const press = () => {
        if (!live) return;
        if (live.mine) live.showAnswers(item);
        else if (!res?.mine) live.ask(item);
      };
      return (
        <Pressable onPress={press} disabled={!live} style={[styles.card, styles.qCard, { width: w, height: h, backgroundColor: t.card }]}>
          <View style={[styles.qTop, { backgroundColor: t.accent, paddingVertical: 12 * k }]}>
            <Text style={[styles.qPrompt, { color: t.onAccent, fontSize: 17 * k }]} numberOfLines={2}>
              {item.text || "Ask me anything"}
            </Text>
          </View>
          <View style={[styles.qBox, { margin: 10 * k, paddingVertical: 10 * k }]}>
            <Text style={{ color: "#8A8A8A", fontSize: 14 * k, fontWeight: "700", textAlign: "center" }}>
              {live?.mine
                ? `${res?.count ?? 0} ${res?.count === 1 ? "answer" : "answers"} · tap to see`
                : res?.mine
                  ? "✓ Sent"
                  : "Type something..."}
            </Text>
          </View>
        </Pressable>
      );
    }
  }
}

function PollSticker({ item, w, h, k, live }: { item: StickerItem; w: number; h: number; k: number; live: StickerLive | null }) {
  const t = TONES[item.tone] ?? TONES.light;
  const res = live?.results[item.id] as PollResult | undefined;
  const options = item.options ?? [];
  const total = res ? res.counts.reduce((a, b) => a + b, 0) : 0;
  const showResults = !!live && (live.mine || (res?.mine !== null && res?.mine !== undefined));
  return (
    <View style={[styles.card, { width: w, height: h, backgroundColor: t.card, padding: 10 * k, gap: 6 * k }]}>
      <Text numberOfLines={2} style={[styles.pollQ, { color: t.ink, fontSize: 16 * k }]}>
        {item.text || "Pick one"}
      </Text>
      {options.map((o, i) => {
        const n = res?.counts[i] ?? 0;
        const pct = total ? Math.round((n / total) * 100) : 0;
        const mineHere = res?.mine === i;
        return (
          <Pressable
            key={i}
            disabled={!live || live.mine || showResults}
            onPress={() => live?.vote(item.id, i)}
            style={[styles.option, { borderColor: mineHere ? t.accent : "rgba(127,127,127,0.35)", height: 0.105 * (w / 0.74) }]}
          >
            {showResults ? (
              <Animated.View
                entering={FadeIn}
                style={[styles.fillBar, { width: `${pct}%`, backgroundColor: t.accent, opacity: mineHere ? 0.45 : 0.22 }]}
              />
            ) : null}
            <Text numberOfLines={1} style={[styles.optionText, { color: t.ink, fontSize: 14 * k }]}>
              {mineHere ? "✓ " : ""}
              {o}
            </Text>
            {showResults ? <Text style={[styles.optionPct, { color: t.ink, fontSize: 13 * k }]}>{pct}%</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

function SliderSticker({ item, w, h, k, live }: { item: StickerItem; w: number; h: number; k: number; live: StickerLive | null }) {
  const t = TONES[item.tone] ?? TONES.light;
  const res = live?.results[item.id] as SliderResult | undefined;
  const answered = res?.mine !== null && res?.mine !== undefined;
  const [drag, setDrag] = useState<number | null>(null);
  const trackW = useRef(1);
  const origin = useRef(0);
  const canSlide = !!live && !live.mine && !answered;
  const pos = drag ?? res?.mine ?? 0.2;
  const set = (x: number) => setDrag(Math.max(0, Math.min(1, x / trackW.current)));
  return (
    <View style={[styles.card, { width: w, height: h, backgroundColor: t.card, padding: 12 * k, gap: 10 * k }]}>
      <Text numberOfLines={2} style={[styles.pollQ, { color: t.ink, fontSize: 16 * k }]}>
        {item.text || "How hyped are you?"}
      </Text>
      <View
        style={styles.track}
        onLayout={(e) => (trackW.current = e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => canSlide}
        onMoveShouldSetResponder={() => canSlide}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => {
          origin.current = e.nativeEvent.pageX - e.nativeEvent.locationX;
          set(e.nativeEvent.locationX);
        }}
        onResponderMove={(e) => set(e.nativeEvent.pageX - origin.current)}
        onResponderRelease={() => {
          if (drag !== null) live?.slide(item.id, drag);
        }}
      >
        <View style={[styles.trackBg, { backgroundColor: "rgba(127,127,127,0.25)" }]} />
        <View style={[styles.trackFill, { width: `${pos * 100}%`, backgroundColor: t.accent }]} />
        {/* the average once you've answered (or it's your story) */}
        {live && (answered || live.mine) && res?.avg !== null && res?.avg !== undefined ? (
          <Animated.View entering={FadeIn} style={[styles.avg, { left: `${res.avg * 100}%`, borderColor: t.ink }]} />
        ) : null}
        <Text style={[styles.thumb, { left: `${pos * 100}%`, fontSize: 30 * k, marginLeft: -15 * k }]}>{item.emoji || "😍"}</Text>
      </View>
      {live?.mine ? (
        <Text style={{ color: t.muted, fontSize: 12 * k, fontWeight: "700" }}>
          {res?.count ?? 0} answered{res?.avg !== null && res?.avg !== undefined ? ` · average ${Math.round(res.avg * 100)}%` : ""}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    alignItems: "center",
    justifyContent: "center",
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 14,
    shadowColor: "#000000",
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 4,
  },
  pillText: {
    fontWeight: "900",
    flexShrink: 1,
  },
  card: {
    borderRadius: 18,
    overflow: "hidden",
    shadowColor: "#000000",
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 5,
  },
  cardTitle: {
    fontWeight: "900",
    letterSpacing: 1,
  },
  big: {
    fontWeight: "900",
    letterSpacing: -0.5,
  },
  pollQ: {
    fontWeight: "900",
    textAlign: "center",
  },
  option: {
    borderWidth: 1.5,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    overflow: "hidden",
  },
  fillBar: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
  },
  optionText: {
    flex: 1,
    fontWeight: "800",
  },
  optionPct: {
    fontWeight: "900",
  },
  track: {
    height: 34,
    justifyContent: "center",
  },
  trackBg: {
    height: 8,
    borderRadius: 4,
  },
  trackFill: {
    position: "absolute",
    left: 0,
    height: 8,
    borderRadius: 4,
  },
  avg: {
    position: "absolute",
    width: 4,
    height: 22,
    borderRadius: 2,
    borderWidth: 2,
    marginLeft: -2,
  },
  thumb: {
    position: "absolute",
  },
  qCard: {
    justifyContent: "space-between",
  },
  qTop: {
    paddingHorizontal: 12,
  },
  qPrompt: {
    fontWeight: "900",
    textAlign: "center",
  },
  qBox: {
    borderRadius: 12,
    backgroundColor: "rgba(127,127,127,0.12)",
  },
});
