import { MaterialCommunityIcons } from "@expo/vector-icons";
import { randomUUID } from "expo-crypto";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import Animated, { FadeIn, FadeOut, SlideInUp, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import Svg from "react-native-svg";

import { ColorBoxSheet, RainbowDot } from "@/components/color-box";
import { BrushStroke, SizeSlider, strokeTouched, ToolPicker, type Tool } from "@/components/draw/brushes";
import { colors, radius, spacing } from "@/constants/theme";
import type { Stroke } from "@/lib/chat";
import { tapLight } from "@/lib/haptics";
import { supabase } from "@/lib/supabase";

// Points live in a 1000 x 1000 box over the chat window, so a doodle lands in
// the same place on every phone.
const BOX = 1000;
const PALETTE = ["#C6FF00", "#FF4FD8", "#3DF2FF", "#FFD54A", "#FF5C5C", "#FFFFFF", "#8E5CFF"];
const SAVE_EVERY = 250; // ms: how often a growing stroke is sent

type Doodle = { id: string; user_id: string; stroke: Stroke };

// Returns the error message, or null when it saved.
const saveStroke = (conversationId: string, id: string, stroke: Stroke) =>
  supabase
    .rpc("save_doodle_stroke", { p_id: id, p_conversation_id: conversationId, p_stroke: stroke })
    .then(({ error }) => (error ? error.message : null));

// The shared drawing layer over the messages. Not drawing: it just shows the
// doodles (taps go through to the chat) with a small pill to hide them or
// start drawing. Drawing: your finger draws; strokes appear live for the
// other person; Undo / Clear / colours / sizes on a slim bar at the top.
export function DoodleLayer({
  conversationId,
  me,
  drawing,
  onStartDrawing,
  onDone,
  onMoreSpace,
}: {
  conversationId: string;
  me: string;
  drawing: boolean;
  onStartDrawing: () => void;
  onDone: () => void;
  onMoreSpace: () => void; // push the messages further up for more room
}) {
  const [doodles, setDoodles] = useState<Doodle[]>([]);
  const [current, setCurrent] = useState<Stroke | null>(null); // my stroke while my finger is down
  const [size, setSize] = useState({ w: 1, h: 1 });
  const [color, setColor] = useState(PALETTE[0]);
  const [width, setWidth] = useState(12); // brush size (box units), set on the slider
  const [tool, setTool] = useState<Tool>("pen");
  const [eraserAt, setEraserAt] = useState<{ x: number; y: number } | null>(null); // where the eraser is (pixels)
  const erased = useRef<Set<string>>(new Set()); // lines wiped during this eraser drag
  const [hidden, setHidden] = useState(false);
  const [sure, setSure] = useState(false); // Clear asks once
  const [picking, setPicking] = useState(false); // the "any colour" box
  const [error, setError] = useState<string | null>(null);
  const live = useRef<{ id: string; stroke: Stroke; dirty: boolean } | null>(null);
  const box = useRef({ w: 1, h: 1 });

  // Load the layer, then follow it live (strokes growing, undo, clear).
  useEffect(() => {
    let alive = true;
    supabase
      .from("chat_doodles")
      .select("id, user_id, stroke")
      .eq("conversation_id", conversationId)
      .order("created_at")
      .then(({ data }) => {
        if (alive) setDoodles((data ?? []) as Doodle[]);
      });
    const upsert = (d: Doodle) =>
      setDoodles((list) => (list.some((x) => x.id === d.id) ? list.map((x) => (x.id === d.id ? d : x)) : [...list, d]));
    const filter = `conversation_id=eq.${conversationId}`;
    const ch = supabase
      .channel(`doodles-${conversationId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_doodles", filter }, (p) => upsert(p.new as Doodle))
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "chat_doodles", filter }, (p) => upsert(p.new as Doodle))
      // deletes can't be filtered: they carry only the id, so drop it if it's ours to show
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "chat_doodles" }, (p) => {
        const id = (p.old as { id?: string }).id;
        if (id) setDoodles((list) => list.filter((x) => x.id !== id));
      })
      .subscribe();
    return () => {
      alive = false;
      supabase.removeChannel(ch);
    };
  }, [conversationId]);

  // Saving a stroke (new or still growing); the other phone sees it live.
  function save(id: string, stroke: Stroke) {
    saveStroke(conversationId, id, stroke).then(setError);
  }

  // While drawing: send the growing stroke every 250 ms.
  useEffect(() => {
    if (!drawing) return;
    const t = setInterval(() => {
      const l = live.current;
      if (l?.dirty) {
        l.dirty = false;
        saveStroke(conversationId, l.id, l.stroke).then(setError);
      }
    }, SAVE_EVERY);
    return () => clearInterval(t);
  }, [drawing, conversationId]);

  const toBox = (x: number, y: number) => [
    Math.round(Math.max(0, Math.min(BOX, (x / box.current.w) * BOX))),
    Math.round(Math.max(0, Math.min(BOX, (y / box.current.h) * BOX))),
  ];
  // Eraser: wipe every line under it (for both people, like Clear).
  function erase(x: number, y: number) {
    setEraserAt({ x, y });
    const [bx, by] = toBox(x, y);
    const hit = doodles.filter((d) => !erased.current.has(d.id) && strokeTouched(d.stroke, bx, by, width * 1.5));
    if (!hit.length) return;
    hit.forEach((d) => erased.current.add(d.id));
    setDoodles((list) => list.filter((d) => !erased.current.has(d.id)));
  }
  function start(x: number, y: number) {
    if (tool === "eraser") {
      erased.current = new Set();
      erase(x, y);
      return;
    }
    live.current = { id: randomUUID(), stroke: { color, width, points: toBox(x, y), brush: tool }, dirty: true };
    setCurrent({ ...live.current.stroke });
  }
  function move(x: number, y: number) {
    if (tool === "eraser") {
      erase(x, y);
      return;
    }
    const l = live.current;
    if (!l) return;
    const [px, py] = toBox(x, y);
    const pts = l.stroke.points;
    if (Math.abs(pts[pts.length - 2] - px) + Math.abs(pts[pts.length - 1] - py) < 5) return; // barely moved
    if (pts.length >= 2900) return; // the database's limit for one stroke
    pts.push(px, py);
    l.dirty = true;
    setCurrent({ ...l.stroke, points: [...pts] });
  }
  function end() {
    if (tool === "eraser") {
      setEraserAt(null);
      const ids = [...erased.current];
      erased.current = new Set();
      if (ids.length) {
        supabase
          .rpc("delete_doodle_strokes", { p_conversation_id: conversationId, p_ids: ids })
          .then(({ error: e }) => setError(e ? e.message : null));
      }
      return;
    }
    const l = live.current;
    live.current = null;
    if (!l) return;
    // keep it on screen as a normal doodle right away, and send the final shape
    setDoodles((list) => [...list.filter((x) => x.id !== l.id), { id: l.id, user_id: me, stroke: l.stroke }]);
    setCurrent(null);
    save(l.id, l.stroke);
  }

  function onLayout(e: LayoutChangeEvent) {
    const { width: w, height: h } = e.nativeEvent.layout;
    box.current = { w, h };
    setSize({ w, h });
  }

  async function undo() {
    tapLight();
    const mine = [...doodles].reverse().find((d) => d.user_id === me);
    if (mine) setDoodles((list) => list.filter((x) => x.id !== mine.id));
    await supabase.rpc("undo_doodle", { p_conversation_id: conversationId });
  }
  async function clear() {
    if (!sure) {
      setSure(true);
      setTimeout(() => setSure(false), 3000);
      return;
    }
    setSure(false);
    setDoodles([]);
    await supabase.rpc("clear_doodles", { p_conversation_id: conversationId });
  }

  const shown = current ? [...doodles.map((d) => d.stroke), current] : doodles.map((d) => d.stroke);
  const visible = drawing || !hidden;

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents={drawing ? "auto" : "box-none"}
      onLayout={onLayout}
      onStartShouldSetResponder={() => drawing}
      onMoveShouldSetResponder={() => drawing}
      onResponderGrant={(e) => start(e.nativeEvent.locationX, e.nativeEvent.locationY)}
      onResponderMove={(e) => move(e.nativeEvent.locationX, e.nativeEvent.locationY)}
      onResponderRelease={end}
      onResponderTerminate={end}
    >
      {drawing ? (
        <Animated.View entering={FadeIn} exiting={FadeOut} style={[StyleSheet.absoluteFill, styles.dim]} pointerEvents="none" />
      ) : null}
      {visible && shown.length ? (
        <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" pointerEvents="none">
          {shown.map((st, i) => (
            <BrushStroke key={i} s={st} sx={size.w / BOX} sy={size.h / BOX} />
          ))}
        </Svg>
      ) : null}
      {eraserAt ? (
        <View
          pointerEvents="none"
          style={[
            styles.eraser,
            {
              left: eraserAt.x - (width * 1.5 * size.w) / BOX,
              top: eraserAt.y - (width * 1.5 * size.w) / BOX,
              width: (width * 3 * size.w) / BOX,
              height: (width * 3 * size.w) / BOX,
            },
          ]}
        />
      ) : null}

      {drawing ? (
        // the slim tool bar (its touches are buttons, not drawing)
        <Animated.View entering={SlideInUp.duration(220)} style={styles.bar} onStartShouldSetResponder={() => true}>
          <View style={styles.dots}>
            {(PALETTE.includes(color) ? PALETTE : [color, ...PALETTE.slice(0, -1)]).map((c) => (
              <Pressable
                key={c}
                onPress={() => setColor(c)}
                onLongPress={() => setPicking(true)} // hold a colour: every colour
                hitSlop={4}
                accessibilityLabel={`Colour ${c}`}
              >
                <View style={[styles.dot, { backgroundColor: c }, color === c && styles.dotOn]} />
              </Pressable>
            ))}
            <RainbowDot onPress={() => setPicking(true)} />
          </View>
          <ToolPicker tool={tool} onTool={setTool} color={color} />
          <View style={styles.tools}>
            <SizeSlider value={width} min={3} max={60} color={tool === "eraser" ? "#FFFFFF" : color} onChange={setWidth} />
            <Pressable onPress={onMoreSpace} hitSlop={6} accessibilityLabel="More space to draw">
              <MaterialCommunityIcons name="arrow-expand-vertical" size={22} color="#FFFFFF" />
            </Pressable>
            <Pressable onPress={undo} hitSlop={6} accessibilityLabel="Undo my last stroke">
              <MaterialCommunityIcons name="undo" size={22} color="#FFFFFF" />
            </Pressable>
            <Pressable onPress={clear} hitSlop={6} accessibilityLabel="Clear the drawing">
              {sure ? (
                <Animated.Text entering={FadeIn} style={styles.sure}>
                  Clear all?
                </Animated.Text>
              ) : (
                <MaterialCommunityIcons name="delete-sweep-outline" size={22} color="#FFFFFF" />
              )}
            </Pressable>
            <Pressable onPress={onDone} style={styles.done} hitSlop={6} accessibilityLabel="Done drawing">
              <MaterialCommunityIcons name="check" size={20} color="#000000" />
            </Pressable>
          </View>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <ColorBoxSheet open={picking} onClose={() => setPicking(false)} onPick={setColor} />
        </Animated.View>
      ) : doodles.length ? (
        // not drawing: a small pill (hide / show, draw)
        <Animated.View entering={FadeIn.duration(200)} style={styles.pill}>
          <Pressable onPress={onStartDrawing} hitSlop={6} accessibilityLabel="Draw">
            <MaterialCommunityIcons name="draw" size={18} color={colors.onAccent} />
          </Pressable>
          <Pressable onPress={() => setHidden((v) => !v)} hitSlop={6} accessibilityLabel={hidden ? "Show the drawing" : "Hide the drawing"}>
            <MaterialCommunityIcons name={hidden ? "eye-off-outline" : "eye-outline"} size={18} color={colors.onAccent} />
          </Pressable>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  eraser: {
    position: "absolute",
    borderRadius: 999,
    borderWidth: 2,
    borderColor: "#FFFFFF",
    backgroundColor: "rgba(255,255,255,0.15)",
  },
  dim: {
    backgroundColor: "rgba(0,0,0,0.25)",
  },
  bar: {
    position: "absolute",
    top: spacing.sm,
    left: spacing.sm,
    right: spacing.sm,
    padding: spacing.sm,
    gap: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: "rgba(10,10,14,0.85)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
  },
  dots: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  dot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.3)",
  },
  dotOn: {
    borderColor: "#FFFFFF",
    transform: [{ scale: 1.2 }],
  },
  tools: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  size: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  sizeOn: {
    backgroundColor: "rgba(255,255,255,0.15)",
  },
  sure: {
    color: "#FF5C5C",
    fontWeight: "900",
    fontSize: 12,
  },
  done: {
    marginLeft: "auto",
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#C6FF00",
    alignItems: "center",
    justifyContent: "center",
  },
  error: {
    color: "#FF5C5C",
    fontSize: 12,
  },
  pill: {
    position: "absolute",
    right: spacing.md,
    top: spacing.sm,
    flexDirection: "row",
    gap: spacing.md,
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
  },
});

// Blank room under the messages while drawing (slides open and closed).
export function DoodleSpace({ height }: { height: number }) {
  const h = useSharedValue(0);
  useEffect(() => {
    h.set(withTiming(height, { duration: 260 }));
  }, [height, h]);
  const style = useAnimatedStyle(() => ({ height: h.get() }));
  return <Animated.View style={style} />;
}
