import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as Location from "expo-location";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, {
  FadeIn,
  FadeInUp,
  SlideInDown,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  ZoomIn,
} from "react-native-reanimated";
import Svg, { Circle, G, Path, Rect } from "react-native-svg";

import { WRAPS, WrapPattern, WrapSwatch, wrapOf, type Wrap } from "@/components/chat/gift-wraps";
import { TurfMap } from "@/components/map/turf-map";
import { colors, fontSize, noFocusRing, radius, spacing } from "@/constants/theme";
import { SERIF_FONT } from "@/lib/sticker-styles";
import { openGift, type ChatMessage, type GiftStamp, type GiftStyle, type LocationStamp } from "@/lib/chat";
import { buzzSuccess, tapLight } from "@/lib/haptics";
import { openPlace } from "@/lib/navigation";
import { timeAgo } from "@/lib/notification-types";
import { formatClock, formatDay } from "@/lib/time";

// ---------------------------------------------------------------------
// Location
// ---------------------------------------------------------------------

// Where am I right now? (asks for permission; a street name on phones)
export async function currentLocation(): Promise<LocationStamp> {
  const perm = await Location.requestForegroundPermissionsAsync();
  if (!perm.granted) throw new Error("Allow location to share where you are.");
  const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  const lat = pos.coords.latitude;
  const lng = pos.coords.longitude;
  let label: string | null = null;
  if (Platform.OS !== "web") {
    const [place] = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng }).catch(() => []);
    if (place) label = [place.name, place.street, place.city].filter(Boolean).slice(0, 2).join(", ") || null;
  }
  return { lat, lng, label };
}

// A shared location: a small map with a pin, the place name, "Open in Maps".
export function LocationMessage({ m, mine }: { m: ChatMessage; mine: boolean }) {
  const s = m.stamp as LocationStamp;
  return (
    <View style={[styles.card, mine && styles.cardMine]}>
      <View style={styles.map} pointerEvents="none">
        <TurfMap
          center={{ lat: s.lat, lng: s.lng }}
          zoom="close"
          markers={[{ id: m.id, lat: s.lat, lng: s.lng, title: "Here" }]}
          interactive={false}
        />
      </View>
      <View style={styles.cardBody}>
        <MaterialCommunityIcons name="map-marker" size={18} color={colors.accent} />
        <Text style={styles.cardText} numberOfLines={1}>
          {s.label ?? "Shared location"}
        </Text>
      </View>
      <Pressable style={styles.cardButton} onPress={() => openPlace(s.lat, s.lng)}>
        <Text style={styles.cardButtonText}>Open in Maps</Text>
      </Pressable>
    </View>
  );
}

// ---------------------------------------------------------------------
// Wrapped messages: gift box, love letter, time capsule, secret
// ---------------------------------------------------------------------

export const GIFT_STYLES: { id: GiftStyle; emoji: string; label: string; hint: string }[] = [
  { id: "box", emoji: "🎁", label: "Gift box", hint: "They tap to unwrap it." },
  { id: "letter", emoji: "💌", label: "Love letter", hint: "An envelope they open." },
  { id: "capsule", emoji: "⏳", label: "Time capsule", hint: "Locked until the time you pick." },
  { id: "secret", emoji: "🤫", label: "Secret", hint: "View once: gone after it's read." },
  { id: "bouquet", emoji: "💐", label: "Bouquet", hint: "Flowers that open up to your words." },
  { id: "cake", emoji: "🎂", label: "Cake", hint: "They blow out the candles to read it." },
];
const dayChip = (midnight: Date, i: number) =>
  i === 0
    ? "Today"
    : i === 1
      ? "Tomorrow"
      : new Date(midnight.getTime() + i * 86400000).toLocaleDateString("en-IN", { weekday: "short", day: "numeric" });
const hourLabel = (h: number) => `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? "AM" : "PM"}`;

// Make one: style, wrapping colour, the words, (capsule) when it opens.
export function GiftMaker({
  open,
  bottomSpace,
  onClose,
  onSend,
}: {
  open: boolean;
  bottomSpace: number;
  onClose: () => void;
  onSend: (stamp: GiftStamp, body: string, sendAt: Date | null) => Promise<void>; // sendAt = scheduled
}) {
  const [style, setStyle] = useState<GiftStyle>("box");
  const [group, setGroup] = useState<Wrap["group"]>("cute"); // which wrapping row is showing
  const [later, setLater] = useState(false); // schedule it
  const [sendDay, setSendDay] = useState(() => (new Date().getHours() === 23 ? 1 : 0)); // the next hour may be tomorrow
  const [sendHour, setSendHour] = useState(() => (new Date().getHours() + 1) % 24);
  const [sendMin, setSendMin] = useState(0);
  const [wrap, setWrap] = useState("lime");
  const [text, setText] = useState("");
  const [openedAt] = useState(() => Date.now());
  const [day, setDay] = useState(1); // tomorrow
  const [hour, setHour] = useState(9);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const midnight = new Date(openedAt);
  midnight.setHours(0, 0, 0, 0);
  const unlock = new Date(midnight.getTime() + day * 86400000 + hour * 3600000);
  const sendAt = later ? new Date(midnight.getTime() + sendDay * 86400000 + sendHour * 3600000 + sendMin * 60000) : null;
  const badSend = !!sendAt && sendAt.getTime() < openedAt + 60000;
  // a capsule must open after it arrives
  const badTime = style === "capsule" && unlock.getTime() < (sendAt ? sendAt.getTime() : openedAt) + 60000;

  async function send() {
    if (!text.trim() || badTime || badSend) return;
    setBusy(true);
    setError(null);
    try {
      await onSend({ style, wrap, unlock_at: style === "capsule" ? unlock.toISOString() : null }, text.trim(), sendAt);
      buzzSuccess();
      setText("");
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't send.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible={open} transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.flex1} behavior="padding">
        <Pressable style={styles.backdrop} onPress={onClose}>
          {open ? (
            <Animated.View entering={SlideInDown.duration(240)} style={[styles.sheet, { paddingBottom: spacing.lg + bottomSpace }]}>
              <Pressable style={styles.gap}>
                <View style={styles.makerHead}>
                  <WrappedArt style={style} wrap={wrap} size={64} />
                  <View style={styles.flex1}>
                    <Text style={styles.title}>Wrap a message</Text>
                    <Text style={styles.hintLeft}>{GIFT_STYLES.find((g) => g.id === style)?.hint}</Text>
                  </View>
                </View>
                <View style={styles.row}>
                  {GIFT_STYLES.map((g) => (
                    <Pressable key={g.id} onPress={() => setStyle(g.id)} style={[styles.chip, style === g.id && styles.chipOn]}>
                      <Text style={[styles.chipText, style === g.id && styles.chipTextOn]}>
                        {g.emoji} {g.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                {style !== "secret" ? (
                  // wrapping: Cute / Bold / Plain, then that row's papers
                  <View style={styles.gap}>
                    <View style={styles.row}>
                      {(["cute", "bold", "plain"] as const).map((g) => (
                        <Pressable key={g} onPress={() => setGroup(g)} style={[styles.chipSmall, group === g && styles.chipOn]}>
                          <Text style={[styles.chipText, group === g && styles.chipTextOn]}>
                            {g === "cute" ? "🎀 Cute" : g === "bold" ? "⚡ Bold" : "Plain"}
                          </Text>
                        </Pressable>
                      ))}
                      <Text style={styles.hintLeft}>{wrapOf(wrap).label}</Text>
                    </View>
                    <View style={styles.row}>
                      {Object.entries(WRAPS)
                        .filter(([, w]) => w.group === group)
                        .map(([key, w]) => (
                          <Pressable
                            key={key}
                            onPress={() => setWrap(key)}
                            style={[styles.swatch, wrap === key && styles.swatchOn]}
                            accessibilityLabel={`${w.label} wrapping`}
                          >
                            <WrapSwatch wrapKey={key} size={30} />
                          </Pressable>
                        ))}
                    </View>
                  </View>
                ) : null}
                <TextInput
                  value={text}
                  onChangeText={setText}
                  placeholder={style === "secret" ? "Your secret (they can read it once)" : "What's inside?"}
                  placeholderTextColor={colors.textMuted}
                  multiline
                  maxLength={1000}
                  style={[styles.input, noFocusRing]}
                />
                {style === "capsule" ? (
                  <Animated.View entering={FadeIn} style={styles.gap}>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} style={styles.slide}>
                      {Array.from({ length: 14 }, (_, i) => (
                        <Pressable key={i} onPress={() => setDay(i)} style={[styles.chip, day === i && styles.chipOn]}>
                          <Text style={[styles.chipText, day === i && styles.chipTextOn]}>
                            {i === 0
                              ? "Today"
                              : i === 1
                                ? "Tomorrow"
                                : new Date(midnight.getTime() + i * 86400000).toLocaleDateString("en-IN", {
                                    weekday: "short",
                                    day: "numeric",
                                  })}
                          </Text>
                        </Pressable>
                      ))}
                    </ScrollView>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} style={styles.slide}>
                      {Array.from({ length: 24 }, (_, h) => (
                        <Pressable key={h} onPress={() => setHour(h)} style={[styles.chip, hour === h && styles.chipOn]}>
                          <Text style={[styles.chipText, hour === h && styles.chipTextOn]}>{hourLabel(h)}</Text>
                        </Pressable>
                      ))}
                    </ScrollView>
                    <Text style={[styles.hint, badTime && styles.error]}>
                      {badTime
                        ? "That time has passed."
                        : `Opens ${formatDay(unlock.toISOString())} at ${formatClock(unlock.toISOString())}.`}
                    </Text>
                  </Animated.View>
                ) : null}
                {/* send now, or schedule it */}
                <View style={styles.row}>
                  <Pressable onPress={() => setLater(false)} style={[styles.chipSmall, !later && styles.chipOn]}>
                    <Text style={[styles.chipText, !later && styles.chipTextOn]}>Send now</Text>
                  </Pressable>
                  <Pressable onPress={() => setLater(true)} style={[styles.chipSmall, later && styles.chipOn]}>
                    <Text style={[styles.chipText, later && styles.chipTextOn]}>🕒 Schedule</Text>
                  </Pressable>
                </View>
                {later ? (
                  <Animated.View entering={FadeIn} style={styles.gap}>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} style={styles.slide}>
                      {Array.from({ length: 7 }, (_, i) => (
                        <Pressable key={i} onPress={() => setSendDay(i)} style={[styles.chip, sendDay === i && styles.chipOn]}>
                          <Text style={[styles.chipText, sendDay === i && styles.chipTextOn]}>{dayChip(midnight, i)}</Text>
                        </Pressable>
                      ))}
                    </ScrollView>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} style={styles.slide}>
                      {Array.from({ length: 24 }, (_, i) => (new Date(openedAt).getHours() + 1 + i) % 24).map((h) => (
                        <Pressable key={h} onPress={() => setSendHour(h)} style={[styles.chip, sendHour === h && styles.chipOn]}>
                          <Text style={[styles.chipText, sendHour === h && styles.chipTextOn]}>{hourLabel(h)}</Text>
                        </Pressable>
                      ))}
                    </ScrollView>
                    <View style={styles.row}>
                      {[0, 15, 30, 45].map((m) => (
                        <Pressable key={m} onPress={() => setSendMin(m)} style={[styles.chip, sendMin === m && styles.chipOn]}>
                          <Text style={[styles.chipText, sendMin === m && styles.chipTextOn]}>:{String(m).padStart(2, "0")}</Text>
                        </Pressable>
                      ))}
                    </View>
                    <Text style={[styles.hintLeft, badSend && styles.error]}>
                      {badSend
                        ? "That time has passed. Pick a later one."
                        : `Arrives ${formatDay(sendAt!.toISOString())} at ${formatClock(sendAt!.toISOString())}. Only you see it until then.`}
                    </Text>
                  </Animated.View>
                ) : null}

                {error ? <Text style={styles.error}>{error}</Text> : null}
                <Pressable
                  style={[styles.send, (!text.trim() || badTime || badSend) && styles.sendOff]}
                  onPress={send}
                  disabled={busy || !text.trim() || badTime || badSend}
                >
                  {busy ? (
                    <ActivityIndicator color={colors.onAccent} />
                  ) : (
                    <Text style={styles.sendText}>{later ? "Schedule gift" : "Send"}</Text>
                  )}
                </Pressable>
              </Pressable>
            </Animated.View>
          ) : null}
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// The wrapped thing itself (box with ribbon + bow, envelope, capsule, secret card).
function WrappedArt({ style, wrap, size }: { style: GiftStyle; wrap: string; size: number }) {
  const w = wrapOf(wrap);
  if (style === "letter") {
    return (
      <Svg width={size * 1.3} height={size} viewBox="0 0 130 100">
        <Path d="M5 15h120v80H5z" fill={w.paper} />
        <WrapPattern wrap={w} clip="M5 15h120v80H5z" x={5} y={15} w={120} h={80} />
        <Path d="M5 15h120v80H5z" fill="none" stroke={w.ribbon} strokeWidth={3} />
        <Path d="M5 15l60 45 60-45" fill="none" stroke={w.ribbon} strokeWidth={3} />
        <Path d="M65 62c-6-8-18-4-12 6l12 10 12-10c6-10-6-14-12-6z" fill="#E3263B" />
      </Svg>
    );
  }
  if (style === "capsule") {
    return (
      <View style={[styles.capsule, { width: size * 1.4, height: size * 0.7, borderColor: w.ribbon }]}>
        <View style={[styles.capsuleHalf, { backgroundColor: w.paper }]} />
        <Text style={{ fontSize: size * 0.4 }}>⏳</Text>
      </View>
    );
  }
  if (style === "secret") {
    return (
      <View style={[styles.secret, { width: size * 1.3, height: size }]}>
        <Text style={{ fontSize: size * 0.45 }}>🤫</Text>
      </View>
    );
  }
  if (style === "bouquet") {
    // wrapping-paper cone + five flowers + leaves
    const petals = ["#FF5C8A", "#FFC233", "#FF8FB8", "#C77DFF", "#FF7A45"];
    const spots = [
      [50, 26],
      [32, 34],
      [68, 34],
      [40, 16],
      [60, 16],
    ];
    return (
      <Svg width={size} height={size * 1.15} viewBox="0 0 100 115">
        <Path d="M30 50 Q20 40 26 30 L38 48 Z" fill="#4CBF5A" />
        <Path d="M70 50 Q80 40 74 30 L62 48 Z" fill="#4CBF5A" />
        {spots.map(([x, y], i) => (
          <G key={i}>
            {[0, 72, 144, 216, 288].map((a) => (
              <Circle
                key={a}
                cx={x + 7 * Math.cos((a * Math.PI) / 180)}
                cy={y + 7 * Math.sin((a * Math.PI) / 180)}
                r={6}
                fill={petals[i]}
              />
            ))}
            <Circle cx={x} cy={y} r={4} fill="#FFE14D" />
          </G>
        ))}
        <Path d="M24 46 L76 46 L56 110 L44 110 Z" fill={w.paper} />
        <WrapPattern wrap={w} clip="M24 46 L76 46 L56 110 L44 110 Z" x={24} y={46} w={52} h={64} />
        <Path d="M24 46 L76 46 L72 56 L28 56 Z" fill="#000000" opacity={0.12} />
        <Path d="M40 78 Q50 72 60 78 L58 86 Q50 80 42 86 Z" fill={w.ribbon} />
      </Svg>
    );
  }
  if (style === "cake") {
    // two layers, pink frosting dripping, three candles
    return (
      <Svg width={size * 1.1} height={size} viewBox="0 0 110 100">
        <Rect x={8} y={60} width={94} height={34} rx={6} fill="#F7DDB0" />
        <Rect x={22} y={34} width={66} height={30} rx={6} fill="#FBE7C4" />
        <Path d="M22 38 H88 V44 Q83 52 78 44 Q72 50 66 44 Q60 52 54 44 Q48 50 42 44 Q36 52 30 44 Q26 49 22 44 Z" fill={w.paper} />
        <Path
          d="M8 64 H102 V70 Q96 78 90 70 Q84 76 78 70 Q72 78 66 70 Q60 76 54 70 Q48 78 42 70 Q36 76 30 70 Q24 78 18 70 Q13 75 8 70 Z"
          fill={w.paper}
        />
        <Rect x={2} y={92} width={106} height={5} rx={2.5} fill={w.ribbon} />
        {[40, 55, 70].map((x, i) => (
          <G key={x}>
            <Rect x={x - 2.5} y={16} width={5} height={20} rx={1.5} fill={["#7FD3FF", "#FFE14D", "#B69CFF"][i]} />
            <Path d={`M${x} 4 C${x + 3} 9 ${x + 4} 12 ${x} 15 C${x - 4} 12 ${x - 3} 9 ${x} 4 Z`} fill="#FF9F1C" />
          </G>
        ))}
      </Svg>
    );
  }
  // gift box: body, a wider lid, the ribbon both ways, and a bow on top
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Path d="M14 44h72v48H14z" fill={w.paper} />
      <WrapPattern wrap={w} clip="M14 44h72v48H14z" x={14} y={44} w={72} h={48} />
      <Path d="M14 44h72v48H14z" fill="#000000" opacity={0.12} />
      <Path d="M8 30h84v16H8z" fill={w.paper} />
      <WrapPattern wrap={w} clip="M8 30h84v16H8z" x={8} y={30} w={84} h={16} />
      <Path d="M44 30h12v62H44z" fill={w.ribbon} />
      <Path d="M8 36h84v5H8z" fill={w.ribbon} opacity={0.9} />
      <Path d="M50 30c-6-14-26-20-26-8 0 7 14 9 26 8z" fill={w.ribbon} />
      <Path d="M50 30c6-14 26-20 26-8 0 7-14 9-26 8z" fill={w.ribbon} />
      <Path d="M45 25h10v8H45z" fill={w.ribbon} />
    </Svg>
  );
}

// The paper the words appear on, per gift (and its ink).
const PAPER: Record<GiftStyle, { backgroundColor: string; borderColor?: string; borderWidth?: number }> = {
  box: { backgroundColor: "#FFFFFF" },
  letter: { backgroundColor: "#FFF6E8", borderColor: "#E8C9A0", borderWidth: 1 },
  capsule: { backgroundColor: "#1B1B22", borderColor: "#8E5CFF", borderWidth: 1 },
  secret: { backgroundColor: "#1A1A22", borderColor: "#8E5CFF", borderWidth: 1 },
  bouquet: { backgroundColor: "#FFE6EF" },
  cake: { backgroundColor: "#FBE7C4", borderColor: "#FF9EC0", borderWidth: 2 },
};
const PAPER_INK: Record<GiftStyle, string> = {
  box: "#111111",
  letter: "#5A3410",
  capsule: "#FFFFFF",
  secret: "#FFFFFF",
  bouquet: "#7A1F45",
  cake: "#4A2A0A",
};

// "2d 4h" / "35m"
function untilText(iso: string, now: number) {
  const mins = Math.max(0, Math.round((new Date(iso).getTime() - now) / 60000));
  if (mins >= 1440) return `${Math.floor(mins / 1440)}d ${Math.floor((mins % 1440) / 60)}h`;
  if (mins >= 60) return `${Math.floor(mins / 60)}h ${mins % 60}m`;
  return `${mins}m`;
}

// A wrapped message in the chat. Tap: it shakes, the lid / flap pops, a
// little burst, and the words appear. The sender can peek and sees "Opened".
export function GiftMessage({ m, mine, now }: { m: ChatMessage; mine: boolean; now: number }) {
  const s = m.stamp as GiftStamp;
  const [words, setWords] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [secretLeft, setSecretLeft] = useState(0); // seconds the secret stays on screen
  const shake = useSharedValue(0);
  const lid = useSharedValue(0);
  const locked = s.style === "capsule" && !!s.unlock_at && new Date(s.unlock_at).getTime() > now;
  const info = GIFT_STYLES.find((g) => g.id === s.style);

  // a secret shows for 10 seconds, then hides again (and is gone on the server)
  useEffect(() => {
    if (secretLeft <= 0) return;
    const t = setTimeout(() => {
      setSecretLeft((n) => n - 1);
      if (secretLeft === 1) setWords(null);
    }, 1000);
    return () => clearTimeout(t);
  }, [secretLeft]);

  async function open() {
    if (busy) return;
    if (locked && !mine) {
      tapLight();
      shake.set(withSequence(withTiming(-1, { duration: 60 }), withTiming(1, { duration: 60 }), withTiming(0, { duration: 60 })));
      setNote(`Not yet! Opens in ${untilText(s.unlock_at!, now)}.`);
      return;
    }
    setBusy(true);
    setNote(null);
    try {
      const body = await openGift(m.id);
      // shake, then the lid flies off
      shake.set(
        withSequence(
          withTiming(-1, { duration: 70 }),
          withTiming(1, { duration: 70 }),
          withTiming(-1, { duration: 70 }),
          withTiming(0, { duration: 70 })
        )
      );
      lid.set(withDelay(280, withTiming(1, { duration: 320 })));
      setTimeout(() => {
        setWords(body);
        buzzSuccess();
        if (s.style === "secret" && !mine) setSecretLeft(10);
      }, 520);
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Couldn't open it.");
    } finally {
      setBusy(false);
    }
  }

  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${shake.get() * 8}deg` }] }));
  const lidStyle = useAnimatedStyle(() => ({
    opacity: 1 - lid.get() * 0.9,
    transform: [{ translateY: -lid.get() * 26 }, { rotate: `${lid.get() * -30}deg` }, { scale: 1 + lid.get() * 0.15 }],
  }));

  const secretGone = s.style === "secret" && !!m.opened_at && !words;
  return (
    <View style={[styles.gift, mine && styles.giftMine]}>
      {words ? (
        // the words, on paper that matches the gift
        <Animated.View entering={FadeInUp.duration(300)} style={[styles.reveal, PAPER[s.style]]}>
          <Text style={[styles.revealLabel, { color: PAPER_INK[s.style], opacity: 0.6 }]}>
            {info?.emoji} {mine ? "You sent" : "For you"}
          </Text>
          <Text style={[styles.revealText, { color: PAPER_INK[s.style] }, s.style === "letter" && styles.letterText]}>{words}</Text>
          {secretLeft > 0 ? <Text style={styles.hint}>Disappears in {secretLeft}s</Text> : null}
          {mine || s.style !== "secret" ? (
            <Pressable onPress={() => setWords(null)} hitSlop={6}>
              <Text style={styles.link}>Wrap it up again</Text>
            </Pressable>
          ) : null}
        </Animated.View>
      ) : (
        <Pressable
          onPress={open}
          disabled={secretGone && !mine}
          style={styles.wrapped}
          accessibilityLabel={`Open ${info?.label ?? "gift"}`}
        >
          <Animated.View style={shakeStyle}>
            <Animated.View style={lidStyle}>
              <WrappedArt style={s.style} wrap={s.wrap} size={112} />
            </Animated.View>
          </Animated.View>
          {busy ? <ActivityIndicator color={colors.accent} /> : null}
          <Text style={styles.giftHint}>
            {secretGone
              ? "Read once. It's gone now."
              : locked
                ? `Opens in ${untilText(s.unlock_at!, now)}`
                : mine
                  ? m.opened_at
                    ? `Opened ✓ ${timeAgo(m.opened_at)}`
                    : "Not opened yet · tap to peek"
                  : m.opened_at
                    ? "Tap to read again"
                    : "Tap to open"}
          </Text>
        </Pressable>
      )}
      {note ? (
        <Animated.Text entering={ZoomIn.duration(160)} style={styles.note}>
          {note}
        </Animated.Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex1: {
    flex: 1,
  },
  card: {
    width: 240,
    borderRadius: radius.md,
    overflow: "hidden",
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardMine: {
    borderColor: colors.accent,
  },
  map: {
    height: 130,
  },
  cardBody: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    padding: spacing.sm,
  },
  cardText: {
    flex: 1,
    color: colors.text,
    fontWeight: "800",
    fontSize: fontSize.sm,
  },
  cardButton: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingVertical: spacing.sm,
    alignItems: "center",
  },
  cardButtonText: {
    color: colors.accent,
    fontWeight: "900",
    fontSize: fontSize.sm,
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
  },
  gap: {
    gap: spacing.sm,
  },
  makerHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "900",
  },
  hint: {
    color: colors.textMuted,
    fontSize: 12,
    textAlign: "center",
  },
  hintLeft: {
    color: colors.textMuted,
    fontSize: 12,
  },
  error: {
    color: colors.danger,
    fontSize: 12,
  },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  slide: {
    flexGrow: 0,
  },
  chip: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    borderColor: colors.border,
    borderWidth: 1,
  },
  chipOn: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  chipText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "700",
  },
  chipTextOn: {
    color: colors.onAccent,
    fontWeight: "900",
  },
  swatch: {
    borderRadius: 18,
    borderWidth: 2,
    borderColor: "transparent",
    padding: 1,
  },
  chipSmall: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    borderColor: colors.border,
    borderWidth: 1,
  },
  swatchOn: {
    borderColor: colors.text,
    transform: [{ scale: 1.15 }],
  },
  input: {
    color: colors.text,
    fontSize: fontSize.md,
    maxHeight: 110,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  send: {
    marginTop: spacing.xs,
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: spacing.md,
    alignItems: "center",
  },
  sendOff: {
    opacity: 0.4,
  },
  sendText: {
    color: colors.onAccent,
    fontWeight: "900",
    fontSize: fontSize.md,
  },
  gift: {
    maxWidth: 240,
    alignItems: "flex-start",
    gap: 4,
  },
  giftMine: {
    alignItems: "flex-end",
  },
  giftHint: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "700",
  },
  letterText: {
    fontFamily: SERIF_FONT,
    fontStyle: "italic",
    fontSize: 17,
  },
  wrapped: {
    alignItems: "center",
    gap: 4,
    paddingTop: spacing.sm,
  },
  giftTitle: {
    color: colors.text,
    fontWeight: "900",
    fontSize: fontSize.md,
  },
  reveal: {
    gap: 6,
    padding: spacing.md,
    borderRadius: radius.md,
    minWidth: 180,
  },
  revealLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "800",
  },
  revealText: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "700",
  },
  link: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: "800",
  },
  note: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: "800",
    textAlign: "center",
  },
  capsule: {
    borderRadius: 999,
    borderWidth: 3,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
  capsuleHalf: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: "50%",
  },
  secret: {
    borderRadius: radius.md,
    backgroundColor: "#1A1A22",
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: "#8E5CFF",
    alignItems: "center",
    justifyContent: "center",
  },
});
