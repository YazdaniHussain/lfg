import { Image } from "expo-image";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { BubbleDecor, DECOR_ROOM, pickDecor } from "@/components/chat/bubble-decor";
import { BookingCard, HuddleCard, TournamentCardMessage } from "@/components/chat/cards";
import { DrawingView } from "@/components/chat/drawing";
import { FileMessage, PhotoMessage, SnapMessage, useMediaUrl, VideoMessage } from "@/components/chat/media";
import { PhotoStickerFace } from "@/components/chat/photo-sticker";
import { PollCard } from "@/components/chat/poll";
import { StickerView } from "@/components/chat/sticker-pack";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import type { BubbleTheme } from "@/components/chat/style-backgrounds";
import type { ChatMessage, PhotoStickerStyle } from "@/lib/chat";
import { formatClock } from "@/lib/time";

type Props = {
  m: ChatMessage;
  mine: boolean;
  me: string; // my user id (who saved a Pitch Report)
  otherName: string; // the other person, e.g. "@riya"
  now: number; // for Pitch Report countdowns
  onLongPress: (m: ChatMessage) => void; // react, reply, pin, info, edit, delete
  reply?: { who: string; text: string } | null; // the message this one answers
  onJumpToReply?: () => void;
  reactions?: { emoji: string; count: number; mine: boolean }[];
  onTapReaction?: (emoji: string) => void; // tap a chip = add / remove that emoji
  senderName?: string | null; // groups: who wrote it (their messages only)
  bubble?: BubbleTheme | null; // the chat background's style: its own bubble colours
};

// A short text for any message (reply quotes, pinned bar).
export function messageSnippet(m: ChatMessage): string {
  if (m.deleted_at) return "Message deleted";
  switch (m.kind) {
    case "text":
      return m.body ?? "";
    case "photo":
      return "📷 Photo";
    case "video":
      return "🎥 Video";
    case "gif":
      return "GIF";
    case "sticker":
    case "photo_sticker":
      return "Sticker";
    case "drawing":
      return "✏️ Drawing";
    case "booking":
      return `🎟️ Booking ${m.booking_code ?? ""}`;
    case "tournament":
      return "🏆 Tournament invite";
    case "huddle":
      return "Huddle: who's in?";
    case "snap":
      return "📸 Pitch Report";
    case "file":
      return `📄 ${(m.stamp as { name?: string } | null)?.name ?? "File"}`;
    case "poll":
      return "📊 Poll";
    default:
      return m.body ?? "";
  }
}

// One message, drawn by its kind. Text gets a coloured bubble; photos, cards
// and stickers stand on their own, with the time under them.
export function MessageBubble({
  m,
  mine,
  me,
  otherName,
  now,
  onLongPress,
  reply,
  onJumpToReply,
  reactions,
  onTapReaction,
  senderName,
  bubble,
}: Props) {
  // a style background paints the text bubbles in its own colours
  const look = bubble ? (mine ? bubble.mine : bubble.theirs) : null;
  const bubbleLook = look ? { backgroundColor: look.bg, borderColor: look.border ?? look.bg, borderWidth: look.border ? 1.5 : 0 } : null;
  const textLook = look ? { color: look.text } : null;
  const time = m.pending
    ? "Sending..."
    : `${m.pinned_at ? "📌 " : ""}${m.disappears_at ? "⏱ " : ""}${formatClock(m.created_at)}${m.edited_at ? " · edited" : ""}`;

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
        <Text style={[styles.eventText, bubble && { backgroundColor: bubble.theirs.bg, color: bubble.theirs.text }]}>
          {m.body} · {formatClock(m.created_at)}
        </Text>
      </View>
    );
  }

  const isText = m.kind === "text";
  // the background style's little sticker on some text messages (+ room for it in the row)
  const decor = isText && bubble && !m.pending ? pickDecor(bubble.pieces, bubble.decorKey, m.id, mine) : null;
  const content = (() => {
    switch (m.kind) {
      case "text":
        return <Text style={[styles.body, mine ? styles.bodyMine : styles.bodyTheirs, textLook]}>{m.body}</Text>;
      case "photo":
        return <PhotoMessage m={m} />;
      case "video":
        return <VideoMessage m={m} />;
      case "gif":
        return m.gif_url ? <Image source={{ uri: m.gif_url }} style={[styles.gif, gifSize(m)]} contentFit="cover" autoplay /> : null;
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
      case "poll":
        return m.poll_id ? <PollCard pollId={m.poll_id} /> : null;
      default:
        return null;
    }
  })();

  return (
    <View style={[styles.row, mine ? styles.right : styles.left, decor && ("top" in decor.corner ? styles.roomTop : styles.roomBottom)]}>
      <View style={mine ? styles.colRight : styles.colLeft}>
        <Pressable
          onLongPress={() => !m.pending && onLongPress(m)}
          delayLongPress={350}
          style={[
            isText && styles.bubble,
            isText && (mine ? styles.mine : styles.theirs),
            isText && bubbleLook,
            m.pending && styles.pending,
          ]}
        >
          {senderName ? (
            <Text style={[styles.sender, isText && mine && styles.quoteWhoMine]} numberOfLines={1}>
              {senderName}
            </Text>
          ) : null}
          {reply ? (
            // the quoted message: tap to jump to it
            <Pressable onPress={onJumpToReply} style={[styles.quote, isText && mine && styles.quoteMine]}>
              <Text style={[styles.quoteWho, isText && mine && styles.quoteWhoMine]} numberOfLines={1}>
                {reply.who}
              </Text>
              <Text style={[styles.quoteText, isText && mine && styles.quoteTextMine]} numberOfLines={2}>
                {reply.text}
              </Text>
            </Pressable>
          ) : null}
          {content}
          {/* captions under photos / videos */}
          {!isText && m.body ? <Text style={[styles.caption]}>{m.body}</Text> : null}
          <Text
            style={[
              styles.time,
              isText ? (mine ? styles.timeMine : styles.timeTheirs) : styles.timeLoose,
              !isText && mine && styles.alignRight,
              isText && textLook && { color: textLook.color, opacity: 0.7 },
            ]}
          >
            {time}
          </Text>
          {/* the background style's little objects, on some messages */}
          {decor ? <BubbleDecor pick={decor} /> : null}
        </Pressable>
        {reactions && reactions.length ? (
          <View style={[styles.reactions, mine ? styles.alignRight : null]}>
            {reactions.map((r) => (
              <Pressable key={r.emoji} onPress={() => onTapReaction?.(r.emoji)} style={[styles.reaction, r.mine && styles.reactionMine]}>
                <Text style={styles.reactionText}>
                  {r.emoji}
                  {r.count > 1 ? ` ${r.count}` : ""}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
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
  roomTop: {
    paddingTop: DECOR_ROOM,
    paddingHorizontal: DECOR_ROOM / 2,
  },
  roomBottom: {
    paddingBottom: DECOR_ROOM,
    paddingHorizontal: DECOR_ROOM / 2,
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
  colRight: {
    alignItems: "flex-end",
    maxWidth: "85%",
  },
  colLeft: {
    alignItems: "flex-start",
    maxWidth: "85%",
  },
  quote: {
    borderLeftColor: colors.accent,
    borderLeftWidth: 3,
    backgroundColor: colors.background,
    borderRadius: radius.sm,
    paddingVertical: 4,
    paddingHorizontal: spacing.sm,
    marginBottom: 4,
    maxWidth: 260,
  },
  quoteMine: {
    backgroundColor: "rgba(0,0,0,0.12)",
    borderLeftColor: colors.onAccent,
  },
  sender: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: "900",
    marginBottom: 2,
  },
  quoteWho: {
    color: colors.accent,
    fontSize: 11,
    fontWeight: "900",
  },
  quoteWhoMine: {
    color: colors.onAccent,
  },
  quoteText: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  quoteTextMine: {
    color: colors.onAccent,
    opacity: 0.8,
  },
  reactions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
    marginTop: -4,
  },
  reaction: {
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
  },
  reactionMine: {
    borderColor: colors.accent,
    backgroundColor: colors.accentSurface,
  },
  reactionText: {
    fontSize: 13,
    color: colors.text,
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
