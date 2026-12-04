import { Image } from "expo-image";
import { useVideoPlayer, VideoView } from "expo-video";
import { useContext, useEffect, useId, useRef } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { GestureDetector, usePanGesture, usePinchGesture, useRotationGesture, useSimultaneousGestures } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import { BgArt, parseBgKey } from "@/components/chat/chat-backgrounds";
import {
  CANVAS_RATIO,
  DRAW_H,
  fontStyle,
  type Background,
  type Item,
  type Layout,
  type MediaItem,
  type Stroke,
  type StickerItem,
  type TextItem,
  mainMedia,
} from "@/lib/story-layout";
import { useStoryUrl } from "@/lib/stories";
import type { StickerStyleId } from "@/lib/sticker-styles";
import { StyleWash } from "@/components/chat/snap-filters";
import { BrushStroke } from "@/components/draw/brushes";
import { StyleBackdrop, StyleDecor, StyledText } from "@/components/stories/story-style";
import { stickerSize, StickerView } from "@/components/stories/story-stickers";
import { MusicContext } from "@/components/stories/story-music";

type Props = {
  layout: Layout;
  width: number;
  editable?: boolean;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  onChange?: (item: Item) => void; // moved / zoomed / turned
  onEditText?: (item: TextItem) => void; // tap a text again to edit it
  onEditSticker?: (item: StickerItem) => void; // tap a sticker again to change it
  paused?: boolean; // videos
};

// A whole story drawn from its layout. In the editor every piece can be
// dragged, pinched to zoom and twisted to turn.
export function StoryCanvas(p: Props) {
  const H = p.width * CANVAS_RATIO;
  // Guide lines ONLY show; they never move anything.
  // bit 1 = centred across, 2 = centred up-down, 4 = level (0 / 180), 8 = upright (90 / 270)
  const guides = useSharedValue(0);
  const pieceX = useSharedValue(0); // the moving piece's centre, for its own level line
  const pieceY = useSharedValue(0);
  const vLine = useAnimatedStyle(() => ({ opacity: guides.get() & 1 ? 1 : 0 }));
  const hLine = useAnimatedStyle(() => ({ opacity: guides.get() & 2 ? 1 : 0 }));
  const levelLine = useAnimatedStyle(() => ({ opacity: guides.get() & 4 ? 1 : 0, top: pieceY.get() - 0.75 }));
  const uprightLine = useAnimatedStyle(() => ({ opacity: guides.get() & 8 ? 1 : 0, left: pieceX.get() - 0.75 }));
  return (
    <MusicContext.Provider value={p.layout.music ?? null}>
      <View style={[styles.canvas, { width: p.width, height: H }]}>
        {p.layout.style ? <StyleBackdrop style={p.layout.style} seed={p.layout.seed ?? "lfg"} /> : <BackgroundView bg={p.layout.bg} />}
        {/* tap empty space: nothing selected */}
        {p.editable ? <Pressable style={StyleSheet.absoluteFill} onPress={() => p.onSelect?.(null)} /> : null}
        {p.layout.items.map((item) =>
          p.editable ? (
            <EditablePiece
              key={item.id}
              item={item}
              W={p.width}
              H={H}
              selected={p.selectedId === item.id}
              guides={guides}
              pieceX={pieceX}
              pieceY={pieceY}
              {...p}
            />
          ) : (
            <StaticPiece key={item.id} item={item} W={p.width} H={H} paused={p.paused} look={p.layout.style ?? null} />
          )
        )}
        {p.layout.style ? (
          <StyleDecor style={p.layout.style} seed={p.layout.seed ?? "lfg"} around={decorBox(p.layout, p.width, H)} />
        ) : null}
        <Drawing strokes={p.layout.drawing} />
        {p.editable ? (
          <>
            <Animated.View pointerEvents="none" style={[styles.vGuide, { left: p.width / 2 - 0.75 }, vLine]} />
            <Animated.View pointerEvents="none" style={[styles.hGuide, { top: H / 2 - 0.75 }, hLine]} />
            <Animated.View pointerEvents="none" style={[styles.hGuide, styles.level, levelLine]} />
            <Animated.View pointerEvents="none" style={[styles.vGuide, styles.level, uprightLine]} />
          </>
        ) : null}
      </View>
    </MusicContext.Provider>
  );
}

export function BackgroundView({ bg }: { bg: Background }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  if (bg.kind === "photo") return <PhotoBackground bg={bg} />;
  if (bg.kind === "art") {
    const art = parseBgKey(bg.key);
    if (art) return <BgArt theme={art.theme} design={art.design} />;
  }
  if (bg.kind === "gradient") {
    return (
      <Svg style={StyleSheet.absoluteFill} viewBox="0 0 100 178" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={`${id}g`} x1="0" y1="0" x2="0.4" y2="1">
            <Stop offset="0" stopColor={bg.colors[0]} />
            <Stop offset="1" stopColor={bg.colors[1]} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={100} height={178} fill={`url(#${id}g)`} />
      </Svg>
    );
  }
  return <View style={[StyleSheet.absoluteFill, { backgroundColor: bg.kind === "color" ? bg.color : "#0B0B0B" }]} />;
}

// A photo filling the whole page (sharp or blurred).
function PhotoBackground({ bg }: { bg: Extract<Background, { kind: "photo" }> }) {
  const signed = useStoryUrl(bg.uri ? null : (bg.path ?? null));
  const src = bg.uri ?? signed ?? null;
  if (!src) return <View style={[StyleSheet.absoluteFill, styles.loading]} />;
  return <Image source={{ uri: src }} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={bg.blur ? 18 : 0} transition={150} />;
}

// Where a piece sits: its box (centred on x, y) and how it's turned.
function box(item: Item, W: number, H: number) {
  if (item.type === "media") {
    const w = item.scale * W;
    const h = w / item.aspect;
    return { left: item.x * W - w / 2, top: item.y * H - h / 2, width: w, height: h };
  }
  if (item.type === "sticker") {
    const { w, h } = stickerSize(item, W);
    return { left: item.x * W - w / 2, top: item.y * H - h / 2, width: w, height: h };
  }
  const maxW = W * 0.9;
  return { left: item.x * W - maxW / 2, top: item.y * H - 60, width: maxW, height: 120 };
}

function StaticPiece({ item, W, H, paused, look }: { item: Item; W: number; H: number; paused?: boolean; look: StickerStyleId | null }) {
  const b = box(item, W, H);
  const zoom = item.type === "media" ? 1 : item.scale; // text and stickers zoom by scaling
  return (
    <View
      // stickers can be tapped while watching (polls, links...); nothing else can
      pointerEvents={item.type === "sticker" ? "box-none" : "none"}
      style={[styles.piece, b, { transform: [{ rotate: `${item.rot}deg` }, { scale: zoom }] }, item.type === "text" && styles.textBox]}
    >
      <PieceContent item={item} W={W} paused={paused} look={look} />
    </View>
  );
}

// Drag (one finger), pinch to zoom and twist to turn (two fingers). The
// live movement runs in shared values; when you let go it's saved.
function EditablePiece({
  layout,
  item,
  W,
  H,
  selected,
  onSelect,
  onChange,
  onEditText,
  onEditSticker,
  paused,
  guides,
  pieceX,
  pieceY,
}: Props & {
  item: Item;
  W: number;
  H: number;
  selected: boolean;
  guides: SharedValue<number>;
  pieceX: SharedValue<number>;
  pieceY: SharedValue<number>;
}) {
  const dx = useSharedValue(0);
  const dy = useSharedValue(0);
  const ds = useSharedValue(1);
  const dr = useSharedValue(0);

  // A saved change arrived: the live offsets start from zero again.
  useEffect(() => {
    dx.set(0);
    dy.set(0);
    ds.set(1);
    dr.set(0);
  }, [item, dx, dy, ds, dr]);

  // Light the guide lines when the piece is centred or straight. They only
  // SHOW it: nothing is moved or held, so you can put it anywhere, any angle.
  const showGuides = () => {
    let flags = 0;
    const cx = item.x * W + dx.get();
    const cy = item.y * H + dy.get();
    if (Math.abs(cx - W / 2) < 3) flags |= 1;
    if (Math.abs(cy - H / 2) < 3) flags |= 2;
    const deg = (((item.rot + (dr.get() * 180) / Math.PI) % 360) + 360) % 360;
    const off180 = Math.abs(((deg + 90) % 180) - 90); // 0 = level (0 or 180)
    if (off180 < 1) flags |= 4;
    else if (Math.abs(off180 - 90) < 1) flags |= 8; // upright (90 or 270)
    pieceX.set(cx);
    pieceY.set(cy);
    guides.set(flags);
  };

  const commit = () => {
    guides.set(0);
    const next: Item = {
      ...item,
      x: item.x + dx.get() / W,
      y: item.y + dy.get() / H,
      scale: Math.max(0.08, Math.min(item.type === "media" ? 3 : 4, item.scale * ds.get())),
      rot: item.rot + (dr.get() * 180) / Math.PI,
    };
    onChange?.(next);
  };

  // on web a drag also ends in a click; a tap right after a drag is not a real tap
  const dragEndedAt = useRef(0);
  const pan = usePanGesture({
    runOnJS: true,
    onActivate: () => onSelect?.(item.id),
    onUpdate: (e) => {
      dx.set(e.translationX);
      dy.set(e.translationY);
      showGuides();
    },
    onDeactivate: () => {
      dragEndedAt.current = Date.now();
      commit();
    },
  });
  const pinch = usePinchGesture({
    runOnJS: true,
    onUpdate: (e) => ds.set(ds.get() * e.scaleChange),
    onDeactivate: commit,
  });
  const rotate = useRotationGesture({
    runOnJS: true,
    onUpdate: (e) => {
      dr.set(dr.get() + e.rotationChange);
      showGuides();
    },
    onDeactivate: commit,
  });
  const gesture = useSimultaneousGestures(pan, pinch, rotate);

  const b = box(item, W, H);
  const textScale = item.type === "media" ? 1 : item.scale; // text and stickers zoom by scaling
  const live = useAnimatedStyle(() => ({
    transform: [
      { translateX: dx.get() },
      { translateY: dy.get() },
      { rotate: `${item.rot + (dr.get() * 180) / Math.PI}deg` },
      { scale: (item.type === "media" ? 1 : textScale) * ds.get() },
    ],
  }));
  // media zoom changes its box size, not a scale transform (keeps it sharp)
  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={[styles.piece, b, item.type === "text" && styles.textBox, live, selected && styles.selected]}>
        <Pressable
          style={styles.fill}
          onPress={() => {
            if (Date.now() - dragEndedAt.current < 300) return;
            if (selected && item.type === "text") onEditText?.(item);
            else if (selected && item.type === "sticker") onEditSticker?.(item);
            else onSelect?.(item.id);
          }}
        >
          <PieceContent item={item} W={W} paused={paused} look={layout.style ?? null} />
        </Pressable>
      </Animated.View>
    </GestureDetector>
  );
}

function PieceContent(props: { item: Item; W: number; paused?: boolean; look: StickerStyleId | null }) {
  const { item, W, paused, look } = props;
  if (item.type === "text") {
    // with a style: the style's lettering
    if (look) return <StyledText style={look} text={item.text} size={26 * (W / 360)} align={item.align} />;
    return <TextPiece item={item} W={W} />;
  }
  if (item.type === "sticker") return <StickerView item={item} W={W} />;
  if (look) {
    // the style lies over the photo like a filter (the photo itself is never cut or boxed)
    return (
      <View style={StyleSheet.absoluteFill}>
        <MediaPiece item={item} paused={paused} />
        <StyleWash style={look} />
      </View>
    );
  }
  return <MediaPiece item={item} paused={paused} />;
}

// Where the main photo sits, in the style's 1080 x 1920 units (for its decorations).
function decorBox(layout: Layout, W: number, H: number) {
  const m = mainMedia(layout);
  if (!m) return { x: 140, y: 560, width: 800, height: 800 }; // no photo: around the middle
  const b = box(m, W, H);
  const k = 1080 / W; // the canvas is 9:16, so the same factor works top to bottom
  return { x: b.left * k, y: b.top * k, width: b.width * k, height: b.height * k };
}

function TextPiece({ item, W }: { item: TextItem; W: number }) {
  const size = 26 * (W / 360);
  const dark = ["#FFFFFF", "#C6FF00", "#3DF2FF", "#FFE14D", "#FFB38A"].includes(item.color);
  return (
    <View style={[styles.textWrap, { alignItems: item.align === "left" ? "flex-start" : item.align === "right" ? "flex-end" : "center" }]}>
      <Text
        style={[
          styles.text,
          fontStyle(item.font),
          {
            fontSize: size,
            lineHeight: size * 1.25,
            color: item.bg === "solid" ? (dark ? "#0B0B0B" : "#FFFFFF") : item.color,
            textAlign: item.align,
          },
          item.bg === "solid" && { backgroundColor: item.color },
          item.bg === "soft" && styles.soft,
          item.bg === "none" && styles.shadow,
        ]}
      >
        {item.text}
      </Text>
    </View>
  );
}

function MediaPiece({ item, paused }: { item: MediaItem; paused?: boolean }) {
  const signed = useStoryUrl(item.uri ? null : (item.path ?? null));
  const src = item.uri ?? signed ?? null;
  if (!src) return <View style={styles.loading} />;
  return item.kind === "video" ? (
    <VideoPiece uri={src} paused={paused} />
  ) : (
    <Image source={{ uri: src }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
  );
}

function VideoPiece({ uri, paused }: { uri: string; paused?: boolean }) {
  // a song on the story mutes the video (a new player when that changes)
  const songOn = useContext(MusicContext) !== null;
  return <VideoPlayerPiece key={String(songOn)} uri={uri} paused={paused} muted={songOn} />;
}

function VideoPlayerPiece({ uri, paused, muted }: { uri: string; paused?: boolean; muted: boolean }) {
  const player = useVideoPlayer(uri, (pl) => {
    pl.loop = true;
    pl.muted = muted;
  });
  useEffect(() => {
    if (paused) player.pause();
    else player.play();
  }, [paused, player]);
  // textureView (Android): drawn like a normal view, so live comments can blend with it
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} surfaceType="textureView" />;
}

export function Drawing({ strokes }: { strokes: Stroke[] }) {
  if (!strokes.length) return null;
  return (
    <Svg style={StyleSheet.absoluteFill} viewBox={`0 0 1000 ${DRAW_H}`} pointerEvents="none">
      {strokes.map((s, i) => (
        <BrushStroke key={i} s={s} />
      ))}
    </Svg>
  );
}

const styles = StyleSheet.create({
  canvas: {
    overflow: "hidden",
    backgroundColor: "#0B0B0B",
  },
  piece: {
    position: "absolute",
    overflow: "hidden",
  },
  textBox: {
    overflow: "visible",
    justifyContent: "center",
  },
  vGuide: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 1.5,
    backgroundColor: "#C6FF00",
  },
  hGuide: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 1.5,
    backgroundColor: "#C6FF00",
  },
  level: {
    backgroundColor: "#3DF2FF", // the piece's own level line: cyan, so it's told apart from the centre lines
  },
  selected: {
    borderColor: "#C6FF00",
    borderWidth: 1.5,
    borderStyle: "dashed",
  },
  fill: {
    flex: 1,
    justifyContent: "center",
  },
  loading: {
    flex: 1,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  textWrap: {
    width: "100%",
  },
  text: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
    overflow: "hidden",
  },
  soft: {
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  shadow: {
    textShadowColor: "rgba(0,0,0,0.55)",
    textShadowRadius: 6,
    textShadowOffset: { width: 0, height: 1 },
  },
});
