import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, { FadeIn, FadeInDown, SlideInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { MusicContext, MusicSticker, MusicTimeContext, useStoryMusic } from "@/components/stories/story-music";
import { noFocusRing, radius, spacing } from "@/constants/theme";
import { CLIP_LENGTHS, MUSIC_CLIP, type MusicLook, type StickerItem, type StoryMusic } from "@/lib/story-layout";
import { supabase } from "@/lib/supabase";

type Track = { id: string; title: string; artist: string; cover: string | null; audio: string; duration: number };
type Line = { t: number; line: string };

const MOODS = ["Hype", "Chill", "Workout", "Lo-fi", "Happy", "Rock", "Hip hop", "Acoustic"];
const LOOKS: {
  look: MusicLook | null;
  label: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
  lyrics?: boolean;
}[] = [
  { look: "cover", label: "Cover", icon: "album" },
  { look: "pill", label: "Name", icon: "music-note" },
  { look: "float", label: "Float", icon: "format-align-center", lyrics: true },
  { look: "karaoke", label: "Karaoke", icon: "microphone-variant", lyrics: true },
  { look: "big", label: "Big words", icon: "format-size", lyrics: true },
  { look: null, label: "No sticker", icon: "eye-off-outline" },
];
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

// Pick a song for the story: search (or a mood), pick its 15 seconds, pick
// how it shows. onDone(null) removes the music.
export function MusicPicker({
  current,
  currentLook,
  onClose,
  onDone,
}: {
  current: StoryMusic | null;
  currentLook: MusicLook | null;
  onClose: () => void;
  onDone: (music: StoryMusic | null, look: MusicLook | null) => void;
}) {
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState("");
  const [tracks, setTracks] = useState<Track[] | null>(null);
  const [failed, setFailed] = useState(false); // the server couldn't be reached
  const [pick, setPick] = useState<Track | null>(current);
  const [start, setStart] = useState(current?.start ?? 0);
  const [len, setLen] = useState(current ? (current.length ?? MUSIC_CLIP) : MUSIC_CLIP);
  const [lines, setLines] = useState<Line[] | null>(null); // the whole song's timed lyrics
  const [look, setLook] = useState<MusicLook | null>(current ? currentLook : "cover");

  // search as you type (a short wait so every letter isn't a request)
  useEffect(() => {
    const t = setTimeout(() => {
      supabase.functions.invoke("music-search", { body: { q } }).then(({ data, error }) => {
        setFailed(!!error);
        setTracks(data?.tracks ?? []);
      });
    }, 350);
    return () => clearTimeout(t);
  }, [q]);

  // lyrics for the picked song (many free songs have none)
  const pickId = pick?.id;
  useEffect(() => {
    if (!pick) return;
    let alive = true;
    supabase.functions
      .invoke("music-search", { body: { lyrics: { title: pick.title, artist: pick.artist, duration: pick.duration } } })
      .then(({ data }) => alive && setLines(data?.lines ?? []));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickId]);

  // the clip's own lyrics, timed from the clip's start (the line already being sung starts at 0)
  const clipLines: Line[] = (lines ?? [])
    .map((l) => ({ t: l.t - start, line: l.line }))
    .filter((l, i, all) => l.t < len && (l.t >= 0 || (all[i + 1]?.t ?? len) > 0))
    .map((l) => ({ t: Math.max(0, l.t), line: l.line }));
  const music: StoryMusic | null = pick ? { ...pick, start, length: len, lyrics: clipLines } : null;
  const hasLyrics = clipLines.length > 0;
  const chosenLook = !hasLyrics && LOOKS.find((l) => l.look === look)?.lyrics ? "cover" : look;
  const time = useStoryMusic(music, !!pick);

  const preview: StickerItem = {
    id: "preview",
    type: "sticker",
    kind: "music",
    text: pick?.title ?? "",
    tone: "dark",
    look: chosenLook ?? "pill",
    x: 0.5,
    y: 0.5,
    scale: 1,
    rot: 0,
  };

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.flex1} behavior="padding">
        <Pressable style={styles.backdrop} onPress={onClose}>
          <Animated.View entering={SlideInDown.duration(220)} style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
            <Pressable style={styles.gap}>
              {!pick ? (
                <>
                  <View style={styles.head}>
                    <Text style={[styles.title, styles.flex1]}>Music</Text>
                    {current ? (
                      <Pressable onPress={() => onDone(null, null)} hitSlop={8}>
                        <Text style={styles.remove}>Remove music</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  <TextInput
                    value={q}
                    onChangeText={setQ}
                    placeholder="Search songs or artists"
                    placeholderTextColor="#777"
                    style={[styles.input, noFocusRing]}
                  />
                  <View style={styles.wrap}>
                    {MOODS.map((m) => (
                      <Pressable key={m} onPress={() => setQ(m)} style={[styles.chip, q === m && styles.chipOn]}>
                        <Text style={[styles.chipText, q === m && styles.chipTextOn]}>{m}</Text>
                      </Pressable>
                    ))}
                  </View>
                  {!tracks ? (
                    <ActivityIndicator color="#C6FF00" style={styles.loading} />
                  ) : (
                    <FlatList
                      data={tracks}
                      keyExtractor={(t) => t.id}
                      style={styles.list}
                      keyboardShouldPersistTaps="handled"
                      ListEmptyComponent={
                        <Text style={styles.hint}>
                          {failed ? "Couldn't reach the music service. Try again in a bit." : "No songs found."}
                        </Text>
                      }
                      renderItem={({ item, index }) => (
                        <Animated.View entering={FadeInDown.delay(Math.min(index, 8) * 30).duration(200)}>
                          <Pressable
                            style={styles.track}
                            onPress={() => {
                              setLines(null);
                              setStart(item.duration > 60 ? 30 : 0); // songs usually get going after the intro
                              setPick(item);
                            }}
                          >
                            {item.cover ? <Image source={{ uri: item.cover }} style={styles.cover} /> : <View style={styles.cover} />}
                            <View style={styles.flex1}>
                              <Text numberOfLines={1} style={styles.trackTitle}>
                                {item.title}
                              </Text>
                              <Text numberOfLines={1} style={styles.hint}>
                                {item.artist} · {mmss(item.duration)}
                              </Text>
                            </View>
                            <MaterialCommunityIcons name="chevron-right" size={22} color="#777" />
                          </Pressable>
                        </Animated.View>
                      )}
                    />
                  )}
                  <Text style={styles.credit}>Free songs from Audius · lyrics from LRCLIB</Text>
                </>
              ) : (
                <Animated.View entering={FadeIn.duration(200)} style={styles.gap}>
                  <View style={styles.head}>
                    <Pressable onPress={() => setPick(null)} hitSlop={8} accessibilityLabel="Back to songs">
                      <MaterialCommunityIcons name="chevron-left" size={26} color="#FFFFFF" />
                    </Pressable>
                    <Text numberOfLines={1} style={[styles.title, styles.flex1]}>
                      {pick.title}
                    </Text>
                  </View>

                  {/* the sticker as it will look, playing along */}
                  <View style={styles.stage}>
                    <MusicContext.Provider value={music}>
                      <MusicTimeContext.Provider value={time}>
                        {chosenLook ? (
                          <MusicSticker item={preview} W={250} />
                        ) : (
                          <Text style={styles.hint}>The song plays with no sticker.</Text>
                        )}
                      </MusicTimeContext.Provider>
                    </MusicContext.Provider>
                  </View>

                  <ClipBar duration={pick.duration} start={start} len={len} onChange={setStart} />
                  <Text style={styles.hint}>
                    Plays {mmss(start)} – {mmss(Math.min(pick.duration, start + len))} · drag to choose
                  </Text>
                  {/* how long the song plays */}
                  <View style={styles.wrap}>
                    {CLIP_LENGTHS.map((n) => (
                      <Pressable
                        key={n}
                        onPress={() => {
                          setLen(n);
                          setStart((s) => Math.max(0, Math.min(s, pick.duration - n)));
                        }}
                        style={[styles.chip, len === n && styles.chipOn]}
                      >
                        <Text style={[styles.chipText, len === n && styles.chipTextOn]}>{n} s</Text>
                      </Pressable>
                    ))}
                  </View>

                  <View style={styles.wrap}>
                    {LOOKS.map((l) => {
                      const off = !!l.lyrics && !hasLyrics;
                      const on = chosenLook === l.look;
                      return (
                        <Pressable
                          key={l.label}
                          disabled={off}
                          onPress={() => setLook(l.look)}
                          style={[styles.look, on && styles.chipOn, off && styles.off]}
                        >
                          <MaterialCommunityIcons name={l.icon} size={20} color={on ? "#0B0B0B" : "#FFFFFF"} />
                          <Text style={[styles.chipText, on && styles.chipTextOn]}>{l.label}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <Text style={styles.hint}>
                    {lines === null
                      ? "Looking for lyrics..."
                      : hasLyrics
                        ? "Lyrics found: they move with the song."
                        : "No lyrics for this part of the song."}
                  </Text>

                  <Pressable style={styles.done} onPress={() => music && onDone(music, chosenLook)}>
                    <Text style={styles.doneText}>Add to story</Text>
                  </Pressable>
                </Animated.View>
              )}
            </Pressable>
          </Animated.View>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// The whole song as a bar; the lime window is the 15 seconds that play. Drag it.
function ClipBar({ duration, start, len, onChange }: { duration: number; start: number; len: number; onChange: (s: number) => void }) {
  const [width, setWidth] = useState(1);
  const origin = useRef({ x: 0, start: 0 });
  const max = Math.max(0, duration - len);
  const win = duration > 0 ? Math.min(1, len / duration) : 1;
  return (
    <View
      style={styles.clip}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => {
        origin.current = { x: e.nativeEvent.pageX, start };
      }}
      onResponderMove={(e) => {
        const dx = e.nativeEvent.pageX - origin.current.x;
        onChange(Math.round(Math.max(0, Math.min(max, origin.current.start + (dx / width) * duration))));
      }}
    >
      {/* a fake waveform so the bar looks like sound */}
      {Array.from({ length: 40 }, (_, i) => (
        <View key={i} style={[styles.wave, { height: 8 + ((i * 37) % 23) }]} />
      ))}
      <View style={[styles.window, { left: duration > 0 ? (start / duration) * width : 0, width: win * width }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)", justifyContent: "flex-end" },
  sheet: {
    backgroundColor: "#16161A",
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
    maxHeight: "88%",
  },
  gap: { gap: spacing.sm },
  head: { flexDirection: "row", alignItems: "center", gap: 4 },
  title: { color: "#FFFFFF", fontSize: 18, fontWeight: "900" },
  remove: { color: "#FF6B6B", fontWeight: "800" },
  input: {
    backgroundColor: "#24242A",
    color: "#FFFFFF",
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  chips: { gap: 6 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: "#24242A" },
  chipOn: { backgroundColor: "#C6FF00" },
  chipText: { color: "#FFFFFF", fontWeight: "700", fontSize: 13 },
  chipTextOn: { color: "#0B0B0B" },
  hint: { color: "#9A9AA2", fontSize: 13 },
  credit: { color: "#66666E", fontSize: 11, textAlign: "center" },
  loading: { marginVertical: 30 },
  list: { maxHeight: 330 },
  track: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 7 },
  cover: { width: 46, height: 46, borderRadius: 8, backgroundColor: "#2A2A30" },
  trackTitle: { color: "#FFFFFF", fontWeight: "800", fontSize: 15 },
  stage: {
    height: 200,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#0B0B0D",
    borderRadius: radius.md,
    overflow: "hidden",
  },
  clip: { height: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 2 },
  wave: { width: 3, borderRadius: 2, backgroundColor: "#4A4A52" },
  window: {
    position: "absolute",
    top: 0,
    bottom: 0,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: "#C6FF00",
    backgroundColor: "rgba(198,255,0,0.18)",
  },
  look: {
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.md,
    backgroundColor: "#24242A",
    width: "31.5%",
  },
  off: { opacity: 0.35 },
  done: { backgroundColor: "#C6FF00", borderRadius: 999, paddingVertical: 13, alignItems: "center", marginTop: 4 },
  doneText: { color: "#0B0B0B", fontWeight: "900", fontSize: 15 },
});
