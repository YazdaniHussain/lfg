import { Image } from "expo-image";
import { useVideoPlayer, VideoView } from "expo-video";
import { useEffect, useId } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { GestureDetector, usePanGesture, usePinchGesture, useRotationGesture, useSimultaneousGestures } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";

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
  type TextItem,
} from "@/lib/story-layout";
import { useStoryUrl } from "@/lib/stories";

type Props = {
  layout: Layout;
  width: number;
  editable?: boolean;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  onChange?: (item: Item) => void; // moved / zoomed / turned
  onEditText?: (item: TextItem) => void; // tap a text again to edit it
  paused?: boolean; // videos
};

// A whole story drawn from its layout. In the editor every piece can be
// dragged, pinched to zoom and twisted to turn.
export function StoryCanvas(p: Props) {
  const H = p.width * CANVAS_RATIO;
  const guides = useSharedValue(0); // bit 1 = centred across, bit 2 = centred up-down, bit 4 = straight
  const vLine = useAnimatedStyle(() => ({ opacity: guides.get() & 1 ? 1 : 0 }));
  const hLine = useAnimatedStyle(() => ({ opacity: guides.get() & 2 ? 1 : 0 }));
  return (
    <View style={[styles.canvas, { width: p.width, height: H }]}>
      <BackgroundView bg={p.layout.bg} />
      {/* tap empty space: nothing selected */}
      {p.editable ? <Pressable style={StyleSheet.absoluteFill} onPress={() => p.onSelect?.(null)} /> : null}
      {p.layout.items.map((item) =>
        p.editable ? (
          <EditablePiece key={item.id} item={item} W={p.width} H={H} selected={p.selectedId === item.id} guides={guides} {...p} />
        ) : (
          <StaticPiece key={item.id} item={item} W={p.width} H={H} paused={p.paused} />
        ),
      )}
      <Drawing strokes={p.layout.drawing} />
      {p.editable ? (
        <>
          <Animated.View pointerEvents="none" style={[styles.vGuide, { left: p.width / 2 - 0.75 }, vLine]} />
          <Animated.View pointerEvents="none" style={[styles.hGuide, { top: H / 2 - 0.75 }, hLine]} />
        </>
      ) : null}
    </View>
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
  const maxW = W * 0.9;
  return { left: item.x * W - maxW / 2, top: item.y * H - 60, width: maxW, height: 120 };
}

function StaticPiece({ item, W, H, paused }: { item: Item; W: number; H: number; paused?: boolean }) {
  const b = box(item, W, H);
  const textScale = item.type === "text" ? item.scale : 1;
  return (
    <View
      pointerEvents="none"
      style={[styles.piece, b, { transform: [{ rotate: `${item.rot}deg` }, { scale: textScale }] }, item.type === "text" && styles.textBox]}
    >
      <PieceContent item={item} W={W} paused={paused} />
    </View>
  );
}

// Drag (one finger), pinch to zoom and twist to turn (two fingers). The
// live movement runs in shared values; when you let go it's saved.
function EditablePiece({
  item,
  W,
  H,
  selected,
  onSelect,
  onChange,
  onEditText,
  paused,
  guides,
}: Props & { item: Item; W: number; H: number; selected: boolean; guides: SharedValue<number> }) {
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

  const SNAP_PX = 8;
  const SNAP_DEG = 4;
  // Snap to the centre lines and to straight angles, and light the guides.
  const snap = () => {
    let flags = 0;
    const cx = item.x * W + dx.get();
    const cy = item.y * H + dy.get();
    if (Math.abs(cx - W / 2) < SNAP_PX) {
      dx.set(W / 2 - item.x * W);
      flags |= 1;
    }
    if (Math.abs(cy - H / 2) < SNAP_PX) {
      dy.set(H / 2 - item.y * H);
      flags |= 2;
    }
    const deg = item.rot + (dr.get() * 180) / Math.PI;
    const nearest = Math.round(deg / 90) * 90;
    if (Math.abs(deg - nearest) < SNAP_DEG) {
      dr.set(((nearest - item.rot) * Math.PI) / 180);
      flags |= 4;
    }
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

  const pan = usePanGesture({
    runOnJS: true,
    onActivate: () => onSelect?.(item.id),
    onUpdate: (e) => {
      dx.set(e.translationX);
      dy.set(e.translationY);
      snap();
    },
    onDeactivate: commit,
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
      snap();
    },
    onDeactivate: commit,
  });
  const gesture = useSimultaneousGestures(pan, pinch, rotate);

  const b = box(item, W, H);
  const textScale = item.type === "text" ? item.scale : 1;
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
            if (selected && item.type === "text") onEditText?.(item);
            else onSelect?.(item.id);
          }}
        >
          <PieceContent item={item} W={W} paused={paused} />
        </Pressable>
      </Animated.View>
    </GestureDetector>
  );
}

function PieceContent({ item, W, paused }: { item: Item; W: number; paused?: boolean }) {
  if (item.type === "text") return <TextPiece item={item} W={W} />;
  return <MediaPiece item={item} paused={paused} />;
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
  const player = useVideoPlayer(uri, (pl) => {
    pl.loop = true;
  });
  useEffect(() => {
    if (paused) player.pause();
    else player.play();
  }, [paused, player]);
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} />;
}

export function Drawing({ strokes }: { strokes: Stroke[] }) {
  if (!strokes.length) return null;
  return (
    <Svg style={StyleSheet.absoluteFill} viewBox={`0 0 1000 ${DRAW_H}`} pointerEvents="none">
      {strokes.map((s, i) => (
        <Path
          key={i}
          d={strokePath(s.points)}
          stroke={s.color}
          strokeWidth={s.width}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      ))}
    </Svg>
  );
}

export function strokePath(points: number[]) {
  if (points.length < 2) return "";
  let d = `M${points[0]} ${points[1]}`;
  for (let i = 2; i < points.length; i += 2) d += ` L${points[i]} ${points[i + 1]}`;
  if (points.length === 2) d += ` L${points[0] + 0.1} ${points[1]}`; // a dot
  return d;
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
