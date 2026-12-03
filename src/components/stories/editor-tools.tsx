import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Animated, { SlideInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient as SvgGradient, Rect, Stop } from "react-native-svg";

import { ColorBoxSheet, RainbowDot } from "@/components/color-box";
import { BrushStroke, SizeSlider, strokeTouched, ToolPicker, type Tool } from "@/components/draw/brushes";
import { StyleBar } from "@/components/stickers/styled/style-bar";
import { BackgroundView } from "@/components/stories/story-canvas";
import { noFocusRing, radius, spacing } from "@/constants/theme";
import { photoColors, type PhotoColors } from "@/lib/photo-colors";
import type { StickerStyleId } from "@/lib/sticker-styles";
import {
  DRAW_H,
  fontStyle,
  FONTS,
  GRADIENTS,
  SOLID_COLORS,
  TEXT_COLORS,
  type Background,
  type Stroke,
  type TextItem,
} from "@/lib/story-layout";

const LIME = "#C6FF00";

// ---------- text ----------
// Type on the story: fonts, colours, a box behind the words, alignment.
export function TextEditor({ item, onDone, onCancel }: { item: TextItem | null; onDone: (t: TextItem) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState<TextItem | null>(item);
  const [lastItem, setLastItem] = useState(item);
  if (item !== lastItem) {
    setLastItem(item);
    setDraft(item);
  }
  if (!draft) return null;
  const set = (patch: Partial<TextItem>) => setDraft({ ...draft, ...patch });

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onCancel}>
      <KeyboardAvoidingView style={styles.textScreen} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <View style={styles.textTop}>
          <Pressable onPress={onCancel} hitSlop={10}>
            <Text style={styles.topBtn}>Cancel</Text>
          </Pressable>
          <View style={styles.row}>
            <Pressable
              onPress={() => set({ align: draft.align === "center" ? "left" : draft.align === "left" ? "right" : "center" })}
              hitSlop={8}
            >
              <MaterialCommunityIcons name={`format-align-${draft.align}`} size={26} color="#FFFFFF" />
            </Pressable>
            <Pressable
              onPress={() => set({ bg: draft.bg === "none" ? "solid" : draft.bg === "solid" ? "soft" : "none" })}
              style={[styles.bgToggle, draft.bg !== "none" && styles.bgToggleOn]}
              hitSlop={8}
            >
              <Text style={[styles.bgToggleText, draft.bg !== "none" && styles.bgToggleTextOn]}>A</Text>
            </Pressable>
          </View>
          <Pressable onPress={() => (draft.text.trim() ? onDone({ ...draft, text: draft.text.trim() }) : onCancel())} hitSlop={10}>
            <Text style={[styles.topBtn, styles.done]}>Done</Text>
          </Pressable>
        </View>

        <View style={styles.textMiddle}>
          <TextInput
            value={draft.text}
            onChangeText={(text) => set({ text })}
            autoFocus
            multiline
            maxLength={300}
            placeholder="Type something..."
            placeholderTextColor="rgba(255,255,255,0.5)"
            style={[
              styles.textInput,
              fontStyle(draft.font),
              { color: draft.bg === "solid" ? "#0B0B0B" : draft.color, textAlign: draft.align },
              draft.bg === "solid" && { backgroundColor: draft.color },
              draft.bg === "soft" && styles.softBox,
              noFocusRing,
            ]}
          />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {FONTS.map((f) => (
            <Pressable key={f.id} onPress={() => set({ font: f.id })} style={[styles.fontChip, draft.font === f.id && styles.fontChipOn]}>
              <Text style={[styles.fontChipText, fontStyle(f.id), draft.font === f.id && styles.fontChipTextOn]}>{f.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.chips, styles.colorsRow]}>
          {TEXT_COLORS.map((c) => (
            <Pressable
              key={c}
              onPress={() => set({ color: c })}
              style={[styles.dot, { backgroundColor: c }, draft.color === c && styles.dotOn]}
            />
          ))}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ---------- background ----------
// Colours, gradients and the 50 Gen Z designs (10 themes x 5).
export function BackgroundSheet({
  open,
  current,
  photoSource,
  onPick,
  onPickPhoto,
  onClose,
}: {
  open: boolean;
  current: Background;
  photoSource: string | null; // a photo in the story (for "From your photo")
  onPick: (b: Background) => void;
  onPickPhoto: () => void; // choose a photo as the background
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets(); // keeps the sheet above the phone's navigation bar
  const [fromPhoto, setFromPhoto] = useState<PhotoColors | null>(null);
  const [hue, setHue] = useState(200);
  const [hueWidth, setHueWidth] = useState(1);

  // the story photo's colours (once the sheet opens)
  useEffect(() => {
    if (!open || !photoSource) return;
    let cancelled = false;
    photoColors(photoSource)
      .then((c) => {
        if (!cancelled) setFromPhoto(c);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [open, photoSource]);
  const shades = [92, 80, 68, 56, 44, 32, 20, 10].map((l) => hsl(hue, 85, l));
  const isColor = (c: string) => current.kind === "color" && current.color === c;
  return (
    <Modal visible={open} transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Animated.View entering={SlideInDown.duration(220)} style={[styles.sheet, { paddingBottom: spacing.lg + insets.bottom }]}>
          <Pressable>
            <Text style={styles.sheetTitle}>Background</Text>
            {fromPhoto ? (
              <>
                <Text style={styles.label}>From your photo</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                  <Pressable
                    onPress={() => onPick({ kind: "gradient", colors: [fromPhoto.top, fromPhoto.bottom] })}
                    style={[styles.swatch, styles.clip]}
                  >
                    <BackgroundView bg={{ kind: "gradient", colors: [fromPhoto.top, fromPhoto.bottom] }} />
                  </Pressable>
                  {fromPhoto.palette.map((c) => (
                    <Pressable
                      key={c}
                      onPress={() => onPick({ kind: "color", color: c })}
                      style={[styles.swatch, { backgroundColor: c }, isColor(c) && styles.dotOn]}
                    />
                  ))}
                </ScrollView>
              </>
            ) : null}
            <Text style={styles.label}>Pick any colour</Text>
            {/* tap the rainbow for a colour, then a shade */}
            <Pressable
              style={styles.hueBar}
              onLayout={(e) => setHueWidth(e.nativeEvent.layout.width)}
              onPress={(e) => setHue(Math.round((e.nativeEvent.locationX / hueWidth) * 360))}
            >
              <Svg style={StyleSheet.absoluteFill} viewBox="0 0 360 10" preserveAspectRatio="none">
                <Defs>
                  <SvgGradient id="hue" x1="0" y1="0" x2="1" y2="0">
                    {[0, 60, 120, 180, 240, 300, 360].map((h) => (
                      <Stop key={h} offset={String(h / 360)} stopColor={hsl(h, 85, 55)} />
                    ))}
                  </SvgGradient>
                </Defs>
                <Rect x={0} y={0} width={360} height={10} fill="url(#hue)" />
              </Svg>
              <View style={[styles.hueMark, { left: (hue / 360) * hueWidth - 6 }]} />
            </Pressable>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {shades.map((c) => (
                <Pressable
                  key={c}
                  onPress={() => onPick({ kind: "color", color: c })}
                  style={[styles.swatch, { backgroundColor: c }, isColor(c) && styles.dotOn]}
                />
              ))}
            </ScrollView>
            <Text style={styles.label}>Photo background</Text>
            <View style={[styles.chips, styles.rowWrap]}>
              <Pressable onPress={onPickPhoto} style={styles.themeChip}>
                <Text style={styles.themeChipText}>Choose a photo</Text>
              </Pressable>
              {current.kind === "photo" ? (
                <Pressable
                  onPress={() => onPick({ ...current, blur: !current.blur })}
                  style={[styles.themeChip, current.blur && styles.themeChipOn]}
                >
                  <Text style={[styles.themeChipText, current.blur && styles.themeChipTextOn]}>Blur</Text>
                </Pressable>
              ) : null}
            </View>
            <Text style={styles.label}>Colours</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {SOLID_COLORS.map((c) => (
                <Pressable
                  key={c}
                  onPress={() => onPick({ kind: "color", color: c })}
                  style={[styles.swatch, { backgroundColor: c }, current.kind === "color" && current.color === c && styles.dotOn]}
                />
              ))}
            </ScrollView>
            <Text style={styles.label}>Gradients</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {GRADIENTS.map((g) => (
                <Pressable key={g.join()} onPress={() => onPick({ kind: "gradient", colors: g })} style={[styles.swatch, styles.clip]}>
                  <BackgroundView bg={{ kind: "gradient", colors: g }} />
                </Pressable>
              ))}
            </ScrollView>
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

// hue 0-360, saturation and lightness in % -> "#RRGGBB"
function hsl(h: number, sat: number, light: number) {
  const s2 = sat / 100;
  const l2 = light / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s2 * Math.min(l2, 1 - l2);
  const f = (n: number) => l2 - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return (
    "#" +
    [f(0), f(8), f(4)]
      .map((x) =>
        Math.round(x * 255)
          .toString(16)
          .padStart(2, "0")
      )
      .join("")
      .toUpperCase()
  );
}

// ---------- drawing ----------
const PEN_COLORS = ["#FFFFFF", "#0B0B0B", "#C6FF00", "#FF4FD8", "#3DF2FF", "#FFE14D", "#FF3B4E", "#7A5CFF"];

// Draw with a finger over the whole story: Pen / Arrow / Highlighter / Glow /
// Eraser, a size slider, any colour, Undo / Done.
export function DrawLayer({ width, strokes, onDone }: { width: number; strokes: Stroke[]; onDone: (strokes: Stroke[]) => void }) {
  const H = width * (DRAW_H / 1000);
  const [lines, setLines] = useState<Stroke[]>(strokes);
  const [color, setColor] = useState(PEN_COLORS[2]);
  const [size, setSize] = useState(14);
  const [tool, setTool] = useState<Tool>("pen");
  const [picking, setPicking] = useState(false); // the "any colour" box
  const current = useRef<number[] | null>(null); // collects points while drawing
  const [live, setLive] = useState<number[] | null>(null); // the same points, to show

  const toPoint = (x: number, y: number) => [Math.round((x / width) * 1000), Math.round((y / H) * DRAW_H)];

  return (
    <View style={StyleSheet.absoluteFill}>
      <View
        style={StyleSheet.absoluteFill}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={(e) => {
          const p = toPoint(e.nativeEvent.locationX, e.nativeEvent.locationY);
          if (tool === "eraser") {
            setLines((l) => l.filter((s) => !strokeTouched(s, p[0], p[1], size * 1.5)));
            return;
          }
          current.current = p;
          setLive(current.current);
        }}
        onResponderMove={(e) => {
          const p = toPoint(e.nativeEvent.locationX, e.nativeEvent.locationY);
          if (tool === "eraser") {
            setLines((l) => l.filter((s) => !strokeTouched(s, p[0], p[1], size * 1.5)));
            return;
          }
          if (!current.current) return;
          current.current = [...current.current, ...p];
          setLive(current.current);
        }}
        onResponderRelease={() => {
          const pts = current.current;
          current.current = null;
          setLive(null);
          if (pts && tool !== "eraser") setLines((l) => [...l, { color, width: size, points: pts, brush: tool }]);
        }}
      >
        <Svg style={StyleSheet.absoluteFill} viewBox={`0 0 1000 ${DRAW_H}`} pointerEvents="none">
          {lines.map((s, i) => (
            <BrushStroke key={i} s={s} />
          ))}
          {live ? <BrushStroke s={{ color, width: size, points: live, brush: tool === "eraser" ? "pen" : tool }} /> : null}
        </Svg>
      </View>
      <View style={styles.drawBar}>
        <Pressable onPress={() => setLines((l) => l.slice(0, -1))} hitSlop={8}>
          <MaterialCommunityIcons name="undo" size={26} color="#FFFFFF" />
        </Pressable>
        <SizeSlider value={size} min={4} max={80} color={tool === "eraser" ? "#FFFFFF" : color} onChange={setSize} />
        <Pressable onPress={() => onDone(lines)} style={styles.doneBtn}>
          <Text style={styles.doneText}>Done</Text>
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.penColors} contentContainerStyle={styles.chips}>
        {/* a colour picked from the box shows first; hold any dot (or tap the rainbow) for every colour */}
        {(PEN_COLORS.includes(color) ? PEN_COLORS : [color, ...PEN_COLORS]).map((c) => (
          <Pressable
            key={c}
            onPress={() => setColor(c)}
            onLongPress={() => setPicking(true)}
            style={[styles.dot, { backgroundColor: c }, color === c && styles.dotOn]}
          />
        ))}
        <RainbowDot onPress={() => setPicking(true)} size={30} />
      </ScrollView>
      <View style={styles.toolRow}>
        <ToolPicker tool={tool} onTool={setTool} color={color} />
      </View>
      <ColorBoxSheet open={picking} onClose={() => setPicking(false)} onPick={setColor} />
    </View>
  );
}

const styles = StyleSheet.create({
  toolRow: {
    position: "absolute",
    alignSelf: "center",
    bottom: 66, // just above the colours
    padding: 4,
    borderRadius: 22,
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  textScreen: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.72)",
    paddingTop: 48,
    paddingBottom: spacing.lg,
  },
  textTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
  },
  topBtn: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 16,
  },
  done: {
    color: LIME,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.lg,
  },
  bgToggle: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  bgToggleOn: {
    backgroundColor: "#FFFFFF",
  },
  bgToggleText: {
    color: "#FFFFFF",
    fontWeight: "900",
  },
  bgToggleTextOn: {
    color: "#0B0B0B",
  },
  textMiddle: {
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
  },
  textInput: {
    fontSize: 30,
    padding: spacing.sm,
    borderRadius: 10,
  },
  softBox: {
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  chips: {
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    alignItems: "center",
  },
  colorsRow: {
    paddingVertical: spacing.md,
  },
  fontChip: {
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: "rgba(255,255,255,0.15)",
  },
  fontChipOn: {
    backgroundColor: "#FFFFFF",
  },
  fontChipText: {
    color: "#FFFFFF",
    fontSize: 14,
  },
  fontChipTextOn: {
    color: "#0B0B0B",
  },
  dot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.6)",
  },
  dotOn: {
    borderColor: LIME,
    borderWidth: 3,
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: "#16161A",
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingVertical: spacing.lg,
    gap: spacing.sm,
  },
  sheetTitle: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "900",
    paddingHorizontal: spacing.lg,
  },
  label: {
    color: "rgba(255,255,255,0.7)",
    fontWeight: "800",
    fontSize: 12,
    paddingHorizontal: spacing.lg,
    marginTop: spacing.sm,
    marginBottom: 4,
  },
  hueBar: {
    height: 28,
    marginHorizontal: spacing.lg,
    borderRadius: 14,
    overflow: "hidden",
    justifyContent: "center",
  },
  hueMark: {
    position: "absolute",
    width: 12,
    top: 2,
    bottom: 2,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  rowWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  swatch: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.25)",
  },
  clip: {
    overflow: "hidden",
  },
  themeChip: {
    paddingVertical: 5,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: "rgba(255,255,255,0.1)",
  },
  themeChipOn: {
    backgroundColor: LIME,
  },
  themeChipText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 12,
  },
  themeChipTextOn: {
    color: "#0B0B0B",
  },
  art: {
    width: 64,
    height: 114,
    borderRadius: 10,
    overflow: "hidden",
    borderWidth: 2,
    borderColor: "transparent",
  },
  artLabel: {
    color: "rgba(255,255,255,0.7)",
    fontSize: 10,
    textAlign: "center",
    marginTop: 2,
  },
  drawBar: {
    position: "absolute",
    top: spacing.md,
    left: spacing.md,
    right: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  sizeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.4)",
  },
  sizeBtnOn: {
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  doneBtn: {
    marginLeft: "auto",
    backgroundColor: LIME,
    borderRadius: radius.pill,
    paddingVertical: 6,
    paddingHorizontal: spacing.lg,
  },
  doneText: {
    color: "#0B0B0B",
    fontWeight: "900",
  },
  penColors: {
    position: "absolute",
    bottom: spacing.md,
    left: 0,
    right: 0,
  },
});

// ---------- style ----------
// The Gen Z style packs from the LFG stickers, for the whole story: Original
// (no style) or Chrome, Acid, Sticker, Aura, Swiss, Sort, 8-Bit. Remix moves
// the style's decorations around.
export function StyleSheetPicker({
  open,
  current,
  onPick,
  onRemix,
  onClose,
}: {
  open: boolean;
  current: StickerStyleId | null;
  onPick: (s: StickerStyleId | null) => void;
  onRemix: () => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets(); // keeps the sheet above the phone's navigation bar
  return (
    <Modal visible={open} transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Animated.View entering={SlideInDown.duration(220)} style={[styles.sheet, { paddingBottom: spacing.lg + insets.bottom }]}>
          <Pressable>
            <Text style={styles.sheetTitle}>Style</Text>
            <Text style={styles.label}>Lies over your photos like a filter, with the style&apos;s backdrop around them</Text>
            <StyleBar<StickerStyleId | "original">
              value={current ?? "original"}
              onChange={(id) => onPick(id === "original" ? null : id)}
              withOriginal
            />
            {current ? (
              <View style={[styles.chips, styles.rowWrap]}>
                <Pressable onPress={onRemix} style={styles.themeChip}>
                  <Text style={styles.themeChipText}>🔀 Remix</Text>
                </Pressable>
              </View>
            ) : null}
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}
