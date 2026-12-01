import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions, type HostInstance } from "react-native";
import Animated, { Easing, FadeIn, FadeOut } from "react-native-reanimated";
import Svg, { Defs, Pattern, Rect } from "react-native-svg";

import { Appear } from "@/components/appear";
import { PrimaryButton } from "@/components/form/primary-button";
import { SegmentedControl } from "@/components/form/segmented-control";
import { PressableScale } from "@/components/pressable-scale";
import { RequirePlayer } from "@/components/require-player";
import { StickerOverlaySvg } from "@/components/stickers/sticker-overlay-svg";
import type { TournamentDesign } from "@/components/stickers/tournament/tournament-art";
import { StickerSvg } from "@/components/stickers/sticker-svg";
import { StyleBar } from "@/components/stickers/styled/style-bar";
import { StyledOverlaySvg, StyledStorySvg } from "@/components/stickers/styled/styled-sticker";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { generateArt, OVERLAY_H, OVERLAY_W, STICKER_H, STICKER_W } from "@/lib/sticker-art";
import { loadStickerData, type StickerData, type StickerKind } from "@/lib/sticker-content";
import { copySticker, shareSticker, stickerToFile } from "@/lib/sticker-share";
import { handOverSticker } from "@/lib/story-handoff";
import { styleById, type StickerStyleId } from "@/lib/sticker-styles";

type Mode = "story" | "overlay";

export default function StickerScreen() {
  const { kind, bookingId, tournamentId } = useLocalSearchParams<{
    kind: StickerKind;
    bookingId?: string;
    tournamentId?: string;
  }>();
  return (
    <RequirePlayer action="make a sticker">
      <Sticker kind={kind} id={bookingId ?? tournamentId} />
    </RequirePlayer>
  );
}

function Sticker({ kind, id }: { kind: StickerKind; id?: string }) {
  const { profile } = useAuth();
  const { width: screenWidth } = useWindowDimensions();
  const previewWidth = Math.min(screenWidth - spacing.xl * 2, 340);

  const [data, setData] = useState<StickerData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("story");
  const [remix, setRemix] = useState(0); // 0 = the original for this game; more = variations
  const [design, setDesign] = useState<TournamentDesign>("kit"); // tournament stickers only
  // Tournament + stats stickers come in Gen Z styles. Game stickers (full
  // story and overlay): "Original" (the generative art / the plain sky + pitch
  // overlay) or a Gen Z style.
  const isGame = kind === "playing" || kind === "played";
  const [look, setLook] = useState<StickerStyleId>("chrome");
  const [gameLook, setGameLook] = useState<StickerStyleId | "original">("original");
  const styled = isGame ? gameLook !== "original" : true;
  const activeLook: StickerStyleId = isGame ? (gameLook === "original" ? "chrome" : gameLook) : look;
  const [busy, setBusy] = useState<"share" | "copy" | "lfg" | null>(null);
  const stickerRef = useRef<HostInstance>(null);

  useEffect(() => {
    loadStickerData(kind, id, profile?.username)
      .then(setData)
      .catch((e: Error) => setError(e.message));
  }, [kind, id, profile?.username]);

  // The art is generated from the seed (+ remix number): same seed, same art.
  const art = useMemo(() => (data ? generateArt(`${data.seed}#${remix}`) : null), [data, remix]);

  const size = mode === "story" ? { width: STICKER_W, height: STICKER_H } : { width: OVERLAY_W, height: OVERLAY_H };
  const previewHeight = mode === "story" ? (previewWidth * STICKER_H) / STICKER_W : (previewWidth * OVERLAY_H) / OVERLAY_W;

  // Share to LFG story: full story = the whole page; overlay = goes on a photo
  // or video you pick next. Opens the story editor with it.
  async function toLfgStory() {
    setBusy("lfg");
    setError(null);
    try {
      const uri = await stickerToFile(stickerRef, size);
      handOverSticker({ uri, mode, aspect: size.width / size.height });
      router.push("/story/new");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't make the sticker.");
    } finally {
      setBusy(null);
    }
  }

  async function run(action: "share" | "copy") {
    if (!data) return;
    setBusy(action);
    setError(null);
    setNotice(null);
    try {
      const name = `${data.fileName}${styled ? `-${activeLook}` : ""}${mode === "overlay" ? "-overlay" : ""}${!styled && remix ? `-v${remix + 1}` : ""}`;
      if (action === "share") {
        await shareSticker(stickerRef, name, size);
      } else {
        await copySticker(stickerRef, size);
        setNotice("Copied! Open your Instagram story on a photo or video and paste it.");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  if (!data || !art) {
    return (
      <View style={styles.centre}>
        {error ? <Text style={styles.error}>{error}</Text> : <ActivityIndicator size="large" color={colors.accent} />}
        {!error ? <Text style={styles.muted}>Generating your sticker...</Text> : null}
      </View>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.modeSwitch}>
        <SegmentedControl
          options={[
            { value: "story", label: "Full story" },
            { value: "overlay", label: "Overlay" },
          ]}
          value={mode}
          onChange={(m) => {
            setMode(m);
            setNotice(null);
          }}
        />
        {/* Tournament stickers: three designs, all from real data. */}
        {kind === "tournament" ? (
          <SegmentedControl
            options={[
              { value: "kit", label: "Kit" },
              { value: "bracket", label: "Bracket" },
              { value: "lineup", label: "Lineup" },
            ]}
            value={design}
            onChange={setDesign}
          />
        ) : null}
        {isGame ? <StyleBar value={gameLook} onChange={setGameLook} withOriginal /> : <StyleBar value={look} onChange={setLook} />}
      </View>

      <Appear index={0} style={styles.frame}>
        {/* Overlay preview sits on a checkerboard (the usual "see-through" sign); only the inner View is saved. */}
        <View style={[styles.previewBox, { width: previewWidth, height: previewHeight }]}>
          {mode === "overlay" ? <Checkerboard width={previewWidth} height={previewHeight} /> : null}
          {/* collapsable={false}: Android must keep this View so view-shot can capture it. */}
          <View ref={stickerRef} collapsable={false} style={{ width: previewWidth, height: previewHeight, backgroundColor: "transparent" }}>
            {/* key: each remix / mode change cross-fades from the old art to the new. */}
            <Animated.View
              key={`${mode}-${remix}-${design}-${styled ? activeLook : ""}`}
              entering={FadeIn.duration(450).easing(Easing.out(Easing.cubic))}
              exiting={FadeOut.duration(250)}
              style={StyleSheet.absoluteFill}
            >
              {styled ? (
                mode === "story" ? (
                  <StyledStorySvg
                    style={activeLook}
                    seed={data.seed}
                    content={data.content}
                    overlay={data.overlay}
                    design={design}
                    width={previewWidth}
                  />
                ) : (
                  <StyledOverlaySvg
                    style={activeLook}
                    seed={data.seed}
                    content={data.content}
                    overlay={data.overlay}
                    design={design}
                    width={previewWidth}
                  />
                )
              ) : mode === "story" ? (
                <StickerSvg art={art} content={data.content} width={previewWidth} />
              ) : (
                <StickerOverlaySvg overlay={data.overlay} content={data.content} width={previewWidth} />
              )}
            </Animated.View>
          </View>
        </View>
      </Appear>

      <Appear index={1}>
        <Text style={styles.caption}>
          {styled ? (
            <>
              {kind === "tournament"
                ? design === "kit"
                  ? "Your team's kit with your real entry number"
                  : design === "bracket"
                    ? "The real draw, your road to the trophy"
                    : "Your team lined up on the real turf"
                : kind === "stats"
                  ? "Your trail across the city's turfs and your last 12 weeks"
                  : "The real sky at the hour you play, above the real turf"}
              {mode === "overlay" ? ", see-through for your own photo" : ""}. Style:{" "}
              <Text style={styles.captionStrong}>{styleById(activeLook).label}</Text>
            </>
          ) : mode === "story" ? (
            <>
              One of a kind, drawn from this game. Style: <Text style={styles.captionStrong}>{art.style}</Text>
            </>
          ) : (
            "See-through: the real turf with every player, under the sky at the hour you played."
          )}
        </Text>
      </Appear>

      <Appear index={2} style={styles.buttons}>
        {/* Remix only for the generative story art; the overlay is all real data. */}
        {mode === "story" && !styled ? (
          <PressableScale style={styles.remix} onPress={() => setRemix((n) => n + 1)}>
            <MaterialCommunityIcons name="shuffle-variant" size={20} color={colors.accent} />
            <Text style={styles.remixText}>Remix</Text>
          </PressableScale>
        ) : null}
        <View style={styles.flex1}>
          {mode === "story" ? (
            <PrimaryButton
              title={Platform.OS === "web" ? "Download PNG" : "Share to story"}
              onPress={() => run("share")}
              loading={busy === "share"}
            />
          ) : (
            <PrimaryButton title="Copy sticker" onPress={() => run("copy")} loading={busy === "copy"} />
          )}
        </View>
      </Appear>

      {mode === "overlay" ? (
        <Appear index={3} style={styles.fullWidth}>
          <PrimaryButton
            title={Platform.OS === "web" ? "Download PNG" : "Share PNG"}
            variant="outline"
            onPress={() => run("share")}
            loading={busy === "share"}
          />
        </Appear>
      ) : null}

      <Appear index={4} style={styles.fullWidth}>
        <PrimaryButton title="Share to LFG story" variant="outline" onPress={toLfgStory} loading={busy === "lfg"} />
      </Appear>

      {notice ? (
        <Animated.Text entering={FadeIn.duration(250)} style={styles.notice}>
          {notice}
        </Animated.Text>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </ScrollView>
  );
}

// Grey-and-dark squares behind the overlay preview, so you can see it's transparent.
function Checkerboard({ width, height }: { width: number; height: number }) {
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
      <Defs>
        <Pattern id="checker" width="24" height="24" patternUnits="userSpaceOnUse">
          <Rect width="24" height="24" fill="#1E1E1E" />
          <Rect width="12" height="12" fill="#2A2A2A" />
          <Rect x="12" y="12" width="12" height="12" fill="#2A2A2A" />
        </Pattern>
      </Defs>
      <Rect width={width} height={height} fill="url(#checker)" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.xl,
    gap: spacing.lg,
    alignItems: "center",
  },
  centre: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
    padding: spacing.xl,
  },
  modeSwitch: {
    alignSelf: "stretch",
    gap: spacing.sm,
  },
  frame: {
    // A soft lime glow around the preview.
    shadowColor: colors.accent,
    shadowOpacity: 0.25,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 0 },
    elevation: 10,
    borderRadius: radius.lg,
  },
  previewBox: {
    borderRadius: radius.lg,
    overflow: "hidden",
    backgroundColor: colors.background,
  },
  caption: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    textAlign: "center",
  },
  captionStrong: {
    color: colors.accent,
    fontWeight: "800",
  },
  buttons: {
    flexDirection: "row",
    gap: spacing.md,
    alignSelf: "stretch",
  },
  fullWidth: {
    alignSelf: "stretch",
  },
  flex1: {
    flex: 1,
  },
  remix: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    borderColor: colors.accent,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
  },
  remixText: {
    color: colors.accent,
    fontSize: fontSize.md,
    fontWeight: "800",
  },
  notice: {
    color: colors.accent,
    fontSize: fontSize.md,
    fontWeight: "700",
    textAlign: "center",
  },
  muted: {
    color: colors.textMuted,
    fontSize: fontSize.md,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.md,
    textAlign: "center",
  },
});
