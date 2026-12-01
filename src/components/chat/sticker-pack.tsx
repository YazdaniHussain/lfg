import { StyleSheet, Text, View } from "react-native";

// LFG's own chat stickers: meme / brain-rot reactions with a sports twist.
// Drawn with plain Views + emoji (no image files), and they keep their own
// colours in every app theme. Shapes: tag, bubble (speech), stamp, neon, circle.
type Shape = "tag" | "bubble" | "stamp" | "neon" | "circle";

export type StickerDef = {
  id: string;
  text: string;
  emoji?: string;
  shape: Shape;
  bg: string;
  fg: string;
  tilt: number; // degrees
  cat: "brainrot" | "reactions" | "turf" | "sport";
};

const LIME = "#C6FF00";
const PINK = "#FF4FD8";
const INK = "#0B0B0B";
const WHITE = "#FFFFFF";
const GOLD = "#FFD54A";
const RED = "#FF5C5C";
const BLUE = "#7CC4FF";
const ORANGE = "#FF8A3D";
const PURPLE = "#B79CFF";

export const STICKER_CATEGORIES: { id: StickerDef["cat"]; label: string }[] = [
  { id: "brainrot", label: "Brain rot" },
  { id: "reactions", label: "Reactions" },
  { id: "turf", label: "On the turf" },
  { id: "sport", label: "Sports" },
];

export const STICKERS: StickerDef[] = [
  // ---- brain rot (sports edition) ----
  { id: "skill-issue", text: "SKILL ISSUE", emoji: "🎯", shape: "stamp", bg: RED, fg: INK, tilt: -6, cat: "brainrot" },
  { id: "aura-plus", text: "+1000 AURA", emoji: "✨", shape: "neon", bg: INK, fg: LIME, tilt: 4, cat: "brainrot" },
  { id: "aura-minus", text: "-1000 AURA", emoji: "💀", shape: "neon", bg: INK, fg: RED, tilt: -4, cat: "brainrot" },
  { id: "sigma-keeper", text: "SIGMA KEEPER", emoji: "🗿", shape: "tag", bg: "#9AA3AE", fg: INK, tilt: 3, cat: "brainrot" },
  { id: "npc-defender", text: "NPC DEFENDER", emoji: "🤖", shape: "tag", bg: BLUE, fg: INK, tilt: -5, cat: "brainrot" },
  { id: "ohio-pitch", text: "ONLY IN OHIO", emoji: "🌽", shape: "bubble", bg: GOLD, fg: INK, tilt: 5, cat: "brainrot" },
  { id: "let-him-cook", text: "LET HIM COOK", emoji: "👨‍🍳", shape: "bubble", bg: WHITE, fg: INK, tilt: -3, cat: "brainrot" },
  { id: "hes-cooked", text: "HE'S COOKED", emoji: "🍳", shape: "stamp", bg: ORANGE, fg: INK, tilt: 6, cat: "brainrot" },
  { id: "fell-off", text: "BRO FELL OFF", emoji: "📉", shape: "tag", bg: RED, fg: WHITE, tilt: -4, cat: "brainrot" },
  { id: "caught-4k", text: "CAUGHT IN 4K", emoji: "📸", shape: "neon", bg: INK, fg: PINK, tilt: 3, cat: "brainrot" },
  { id: "main-character", text: "MAIN CHARACTER", emoji: "⭐", shape: "tag", bg: GOLD, fg: INK, tilt: -2, cat: "brainrot" },
  { id: "built-different", text: "BUILT DIFFERENT", emoji: "💪", shape: "stamp", bg: LIME, fg: INK, tilt: 5, cat: "brainrot" },
  { id: "delulu", text: "DELULU STRIKER", emoji: "🦄", shape: "bubble", bg: PINK, fg: INK, tilt: -5, cat: "brainrot" },
  { id: "touch-turf", text: "TOUCH TURF", emoji: "🌱", shape: "tag", bg: LIME, fg: INK, tilt: 4, cat: "brainrot" },
  { id: "ratio-benched", text: "RATIO + BENCHED", emoji: "🪑", shape: "stamp", bg: WHITE, fg: INK, tilt: -6, cat: "brainrot" },
  { id: "no-shot", text: "NO SHOT", emoji: "😳", shape: "bubble", bg: BLUE, fg: INK, tilt: 3, cat: "brainrot" },
  { id: "its-giving", text: "IT'S GIVING GOAL", emoji: "💅", shape: "neon", bg: INK, fg: PURPLE, tilt: -3, cat: "brainrot" },
  { id: "rent-free", text: "LIVING RENT FREE", emoji: "🧠", shape: "tag", bg: PURPLE, fg: INK, tilt: 5, cat: "brainrot" },

  // ---- reactions ----
  { id: "im-dead", text: "I'M DEAD", emoji: "💀", shape: "circle", bg: WHITE, fg: INK, tilt: -6, cat: "reactions" },
  { id: "nooo", text: "NOOOO", emoji: "😭", shape: "bubble", bg: BLUE, fg: INK, tilt: 4, cat: "reactions" },
  { id: "bro", text: "bro.", emoji: "🗿", shape: "circle", bg: "#9AA3AE", fg: INK, tilt: 5, cat: "reactions" },
  { id: "clown", text: "CLOWN TOUCH", emoji: "🤡", shape: "tag", bg: RED, fg: WHITE, tilt: -4, cat: "reactions" },
  { id: "saw-that", text: "I SAW THAT", emoji: "👀", shape: "bubble", bg: WHITE, fg: INK, tilt: 3, cat: "reactions" },
  { id: "respect", text: "RESPECT", emoji: "🫡", shape: "stamp", bg: GOLD, fg: INK, tilt: -5, cat: "reactions" },
  { id: "cap", text: "THAT'S CAP", emoji: "🧢", shape: "tag", bg: BLUE, fg: INK, tilt: 4, cat: "reactions" },
  { id: "no-cap", text: "NO CAP", emoji: "✅", shape: "tag", bg: LIME, fg: INK, tilt: -3, cat: "reactions" },
  { id: "cold", text: "ICE COLD", emoji: "🥶", shape: "neon", bg: INK, fg: BLUE, tilt: 5, cat: "reactions" },
  { id: "w", text: "W", emoji: "🏆", shape: "circle", bg: LIME, fg: INK, tilt: -8, cat: "reactions" },
  { id: "l", text: "L", emoji: "🫠", shape: "circle", bg: RED, fg: INK, tilt: 7, cat: "reactions" },
  { id: "gg", text: "GG WP", emoji: "🤝", shape: "neon", bg: INK, fg: LIME, tilt: 5, cat: "reactions" },
  { id: "fire", text: "ON FIRE", emoji: "🔥", shape: "circle", bg: ORANGE, fg: INK, tilt: 6, cat: "reactions" },

  // ---- on the turf ----
  { id: "lfg", text: "LET'S GOOO", emoji: "🚀", shape: "tag", bg: LIME, fg: INK, tilt: -6, cat: "turf" },
  { id: "whos-in", text: "WHO'S IN?", emoji: "🙋", shape: "bubble", bg: WHITE, fg: INK, tilt: 3, cat: "turf" },
  { id: "one-spot", text: "1 SPOT LEFT", emoji: "⚡", shape: "neon", bg: INK, fg: WHITE, tilt: -5, cat: "turf" },
  { id: "on-my-way", text: "ON MY WAY", emoji: "🏃", shape: "tag", bg: LIME, fg: INK, tilt: -3, cat: "turf" },
  { id: "five-min", text: "5 MIN, I SWEAR", emoji: "⏳", shape: "bubble", bg: GOLD, fg: INK, tilt: 4, cat: "turf" },
  { id: "late-again", text: "LATE AGAIN", emoji: "🐢", shape: "stamp", bg: RED, fg: INK, tilt: -4, cat: "turf" },
  { id: "rain-check", text: "RAIN CHECK", emoji: "☔", shape: "tag", bg: BLUE, fg: INK, tilt: 3, cat: "turf" },
  { id: "game-on", text: "GAME ON", emoji: "🔥", shape: "tag", bg: PINK, fg: INK, tilt: -4, cat: "turf" },
  { id: "booked", text: "BOOKED IT", emoji: "🎟️", shape: "stamp", bg: LIME, fg: INK, tilt: 5, cat: "turf" },
  { id: "run-it-back", text: "RUN IT BACK", emoji: "🔁", shape: "neon", bg: INK, fg: LIME, tilt: -3, cat: "turf" },
  { id: "floodlights", text: "LIGHTS ON", emoji: "💡", shape: "neon", bg: INK, fg: GOLD, tilt: 4, cat: "turf" },
  { id: "water-break", text: "WATER BREAK", emoji: "💧", shape: "bubble", bg: BLUE, fg: INK, tilt: -5, cat: "turf" },

  // ---- sports ----
  { id: "siuuu", text: "SIUUU", emoji: "⚽", shape: "stamp", bg: WHITE, fg: INK, tilt: -6, cat: "sport" },
  { id: "howzat", text: "HOWZAT?!", emoji: "🏏", shape: "bubble", bg: LIME, fg: INK, tilt: 5, cat: "sport" },
  { id: "six", text: "THAT'S A SIX", emoji: "6️⃣", shape: "neon", bg: INK, fg: LIME, tilt: -4, cat: "sport" },
  { id: "smash", text: "SMASH!", emoji: "🏸", shape: "tag", bg: PINK, fg: INK, tilt: 4, cat: "sport" },
  { id: "and-one", text: "AND ONE!", emoji: "🏀", shape: "tag", bg: ORANGE, fg: INK, tilt: -3, cat: "sport" },
  { id: "goat", text: "GOAT", emoji: "🐐", shape: "stamp", bg: GOLD, fg: INK, tilt: -4, cat: "sport" },
  { id: "trophy", text: "CHAMPS", emoji: "🏆", shape: "circle", bg: GOLD, fg: INK, tilt: -6, cat: "sport" },
  { id: "cricket", text: "CRICKET", emoji: "🏏", shape: "circle", bg: LIME, fg: INK, tilt: 5, cat: "sport" },
  { id: "football", text: "FOOTBALL", emoji: "⚽", shape: "circle", bg: WHITE, fg: INK, tilt: -5, cat: "sport" },
  { id: "shuttle", text: "BADMINTON", emoji: "🏸", shape: "circle", bg: PINK, fg: INK, tilt: 6, cat: "sport" },
];

export function stickerById(id: string | null): StickerDef | undefined {
  return STICKERS.find((s) => s.id === id);
}

export function StickerView({ id, size = 120 }: { id: string; size?: number }) {
  const s = stickerById(id);
  if (!s) return null;
  const k = size / 120;
  const round = s.shape === "circle";
  const corner = round ? size : s.shape === "bubble" ? 22 * k : s.shape === "neon" ? 14 * k : 8 * k;
  const face = [
    styles.face,
    {
      backgroundColor: s.bg,
      borderRadius: corner,
      borderWidth: (s.shape === "stamp" ? 0 : 3) * k,
      borderColor: s.shape === "neon" ? s.fg : INK,
      paddingHorizontal: (round ? 6 : 12) * k,
      paddingVertical: (round ? 6 : 8) * k,
      minWidth: round ? size * 0.82 : undefined,
      minHeight: round ? size * 0.82 : undefined,
      maxWidth: size * 1.25,
    },
  ];

  return (
    <View style={[styles.wrap, { minWidth: size, minHeight: size * 0.8, transform: [{ rotate: `${s.tilt}deg` }] }]}>
      <View>
        {/* hard shadow (not on neon: it glows instead) */}
        {s.shape !== "neon" ? (
          <View
            style={[
              StyleSheet.absoluteFill,
              styles.shadow,
              { borderRadius: corner, transform: [{ translateX: 5 * k }, { translateY: 5 * k }] },
            ]}
          />
        ) : null}
        <View
          style={[
            face,
            s.shape === "neon" && {
              shadowColor: s.fg,
              shadowOpacity: 0.9,
              shadowRadius: 10 * k,
              shadowOffset: { width: 0, height: 0 },
              elevation: 8,
            },
          ]}
        >
          {/* stamp: a second, dashed border inside */}
          {s.shape === "stamp" ? (
            <View style={[StyleSheet.absoluteFill, styles.stampLine, { margin: 4 * k, borderRadius: 6 * k, borderWidth: 2.5 * k }]} />
          ) : null}
          {s.emoji ? <Text style={{ fontSize: (round ? 34 : 26) * k, textAlign: "center" }}>{s.emoji}</Text> : null}
          <Text
            style={[styles.text, { color: s.fg, fontSize: (s.text.length > 11 ? 14 : s.text.length > 6 ? 17 : 22) * k }]}
            numberOfLines={2}
          >
            {s.text}
          </Text>
        </View>
        {/* speech-bubble tail */}
        {s.shape === "bubble" ? (
          <View
            style={[
              styles.tail,
              { backgroundColor: s.bg, width: 16 * k, height: 16 * k, left: 18 * k, bottom: -6 * k, borderWidth: 3 * k },
            ]}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    justifyContent: "center",
  },
  face: {
    alignItems: "center",
    justifyContent: "center",
  },
  shadow: {
    backgroundColor: INK,
  },
  stampLine: {
    borderColor: INK,
    borderStyle: "dashed",
  },
  text: {
    fontWeight: "900",
    textAlign: "center",
    letterSpacing: 0.3,
  },
  tail: {
    position: "absolute",
    borderColor: INK,
    borderTopWidth: 0,
    borderLeftWidth: 0,
    transform: [{ rotate: "45deg" }],
  },
});
