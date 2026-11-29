import { Image } from "expo-image";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { BookingCard, HuddleCard, TournamentCardMessage } from "@/components/chat/cards";
import { DrawingView } from "@/components/chat/drawing";
import { FileMessage, PhotoMessage, SnapMessage, useMediaUrl, VideoMessage } from "@/components/chat/media";
import { PhotoStickerFace } from "@/components/chat/photo-sticker";
import { StickerView } from "@/components/chat/sticker-pack";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import type { ChatMessage, PhotoStickerStyle } from "@/lib/chat";
import { formatClock } from "@/lib/time";

type Props = {
  m: ChatMessage;
  mine: boolean;
  me: string; // my user id (who saved a Pitch Report)
  otherName: string; // the other person, e.g. "@riya"
  now: number; // for Pitch Report countdowns
  onLongPress: (m: ChatMessage) => void; // Edit / Delete / Copy
};

// One message, drawn by its kind. Text gets a coloured bubble; photos, cards
// and stickers stand on their own, with the time under them.
export function MessageBubble({ m, mine, me, otherName, now, onLongPress }: Props) {
  const time = m.pending ? "Sending..." : `${formatClock(m.created_at)}${m.edited_at ? " · edited" : ""}`;

  if (m.deleted_at) {
    return (
      <View style={[styles.row, mine ? styles.right : styles.left]}>
        <View style={[styles.bubble, styles.deleted]}>
          <Text style={styles.deletedText}>🚫 Message deleted</Text>
        </View>
      </View>
    );
  }

  // "@riya set the chat background ...": a small line in the middle.
  if (m.kind === "event") {
    return (
      <View style={styles.event}>
        <Text style={styles.eventText}>
          {m.body} · {formatClock(m.created_at)}
        </Text>
      </View>
    );
  }

  const isText = m.kind === "text";
  const content = (() => {
    switch (m.kind) {
      case "text":
        return <Text style={[styles.body, mine ? styles.bodyMine : styles.bodyTheirs]}>{m.body}</Text>;
      case "photo":
        return <PhotoMessage m={m} />;
      case "video":
        return <VideoMessage m={m} />;
      case "gif":
        return m.gif_url ? (
          <Image source={{ uri: m.gif_url }} style={[styles.gif, gifSize(m)]} contentFit="cover" autoplay />
        ) : null;
      case "sticker":
        return m.sticker ? <StickerView id={m.sticker} size={120} /> : null;
      case "drawing":
        return m.drawing ? (
          <View style={styles.drawing}>
            <DrawingView strokes={m.drawing.strokes} size={200} />
          </View>
        ) : null;
      case "booking":
        return m.booking_code ? <BookingCard code={m.booking_code} /> : null;
      case "tournament":
        return m.tournament_id ? <TournamentCardMessage id={m.tournament_id} /> : null;
      case "huddle":
        return m.huddle_id ? <HuddleCard id={m.huddle_id} /> : null;
      case "snap":
        return <SnapMessage m={m} now={now} me={me} otherName={otherName} />;
      case "photo_sticker":
        return <PhotoSticker m={m} />;
      case "file":
        return <FileMessage m={m} mine={mine} />;
      default:
        return null;
    }
  })();

  return (
    <View style={[styles.row, mine ? styles.right : styles.left]}>
      <Pressable
        onLongPress={() => !m.pending && onLongPress(m)}
        delayLongPress={350}
        style={[isText && styles.bubble, isText && (mine ? styles.mine : styles.theirs), m.pending && styles.pending]}
      >
        {content}
        {/* captions under photos / videos */}
        {!isText && m.body ? <Text style={[styles.caption]}>{m.body}</Text> : null}
        <Text style={[styles.time, isText ? (mine ? styles.timeMine : styles.timeTheirs) : styles.timeLoose, !isText && mine && styles.alignRight]}>
          {time}
        </Text>
      </Pressable>
    </View>
  );
}

// A sticker made from a photo: the photo (private link) + its saved look.
function PhotoSticker({ m }: { m: ChatMessage }) {
  const url = useMediaUrl(m.media_path);
  const look = (m.stamp as PhotoStickerStyle | null) ?? { shape: "diecut" };
  return <PhotoStickerFace uri={url ?? null} look={look} size={150} />;
}

function gifSize(m: ChatMessage) {
  const w = m.width ?? 200;
  const h = m.height ?? 200;
  const k = Math.min(200 / w, 220 / h);
  return { width: Math.round(w * k), height: Math.round(h * k) };
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
  },
  event: {
    alignItems: "center",
    paddingVertical: 2,
  },
  eventText: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: "700",
    textAlign: "center",
    backgroundColor: colors.card,
    borderRadius: radius.pill,
    paddingVertical: 3,
    paddingHorizontal: spacing.md,
    overflow: "hidden",
  },
  right: {
    justifyContent: "flex-end",
  },
  left: {
    justifyContent: "flex-start",
  },
  alignRight: {
    alignSelf: "flex-end",
  },
  bubble: {
    maxWidth: 280,
    borderRadius: radius.lg,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    gap: 2,
  },
  mine: {
    backgroundColor: colors.accent,
    borderBottomRightRadius: radius.sm,
  },
  theirs: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderBottomLeftRadius: radius.sm,
  },
  pending: {
    opacity: 0.6,
  },
  deleted: {
    borderColor: colors.border,
    borderWidth: 1,
    borderStyle: "dashed",
  },
  deletedText: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontStyle: "italic",
  },
  body: {
    fontSize: fontSize.md,
  },
  bodyMine: {
    color: colors.onAccent,
    fontWeight: "600",
  },
  bodyTheirs: {
    color: colors.text,
  },
  gif: {
    borderRadius: radius.md,
  },
  drawing: {
    borderRadius: radius.md,
    overflow: "hidden",
  },
  caption: {
    color: colors.text,
    fontSize: fontSize.md,
    marginTop: 4,
    maxWidth: 240,
  },
  time: {
    fontSize: 10,
  },
  timeMine: {
    color: colors.onAccent,
    opacity: 0.7,
    alignSelf: "flex-end",
  },
  timeTheirs: {
    color: colors.textMuted,
    alignSelf: "flex-end",
  },
  timeLoose: {
    color: colors.textMuted,
    marginTop: 3,
  },
});
