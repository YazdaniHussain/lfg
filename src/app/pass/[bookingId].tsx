import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, FadeIn, FadeInDown, FadeOut } from "react-native-reanimated";

import { Appear } from "@/components/appear";
import { ShareInLfgButton } from "@/components/chat/chat-buttons";
import { NeededMeter } from "@/components/booking/needed-meter";
import { PrintReveal } from "@/components/booking/print-reveal";
import { PrimaryButton } from "@/components/form/primary-button";
import { SegmentedControl } from "@/components/form/segmented-control";
import { CancelledStamp } from "@/components/games/cancelled-stamp";
import { MoreMenu, type MenuItem } from "@/components/more-menu";
import { PressableScale } from "@/components/pressable-scale";
import { PhotoViewer, type ViewerPhoto } from "@/components/reviews/photo-viewer";
import { ShareWhatsAppButton } from "@/components/share-whatsapp-button";
import { Stars } from "@/components/stars";
import { WhosPlaying } from "@/components/whos-playing";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { canCancel, cancelBooking, fetchMyGame, groupOf, isPayer, leaveBookingSpot, type MyGame } from "@/lib/games";
import { directionsUrl, openDirections } from "@/lib/navigation";
import { setSlotLock } from "@/lib/booking";
import { bookingCancelFee, formatRupees, playersNeeded } from "@/lib/pricing";
import { deleteReview, fetchMyReview, removeReviewComment, removeReviewPhoto, type MyReview } from "@/lib/reviews";
import { mediaUrl } from "@/lib/turfs";
import { claimLink } from "@/lib/share";
import { formatDay, formatTimeRange } from "@/lib/time";
import { GameRain } from "@/components/rain-chip";

// The booking pass: like a movie ticket, one code for everyone in the booking.
export default function PassScreen() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const { session } = useAuth();
  const [game, setGame] = useState<MyGame | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [justCancelled, setJustCancelled] = useState(false); // play the stamp only then
  const [leaving, setLeaving] = useState(false);
  const [review, setReview] = useState<MyReview | null>(null); // your rating of this game
  const [viewing, setViewing] = useState<ViewerPhoto | null>(null); // one of your review photos, big
  const [locking, setLocking] = useState(false);

  // Your review of this game; re-checked when you come back from rating it.
  useFocusEffect(
    useCallback(() => {
      fetchMyReview(bookingId)
        .then(setReview)
        .catch(() => setReview(null));
    }, [bookingId])
  );

  useEffect(() => {
    fetchMyGame(bookingId)
      .then(setGame)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [bookingId]);

  if (loading) {
    return <ActivityIndicator style={styles.centre} size="large" color={colors.accent} />;
  }
  if (!game || !game.slot) {
    return (
      <View style={styles.centre}>
        <Text style={styles.muted}>{error ?? "This booking isn't available."}</Text>
      </View>
    );
  }

  const slot = game.slot;
  const group = groupOf(game);
  const needed = playersNeeded(slot.turf); // players this individual game needs (018)
  const cancelled = game.status === "cancelled";
  const payer = isPayer(game, session?.user.id); // false = you joined with the code
  const allowed = payer && canCancel(game);
  const what =
    slot.mode === "group" && game.role === "host"
      ? `Whole turf · ${slot.visibility === "open" ? "Open to others" : "Private"}`
      : `${game.spots} ${game.spots === 1 ? "spot" : "spots"}`;
  const amountText = game.amount === 0 ? "Free" : formatRupees(game.amount);
  // Cancelling now: free until 6 hours before, then 15% stays with the turf (025).
  const fee = bookingCancelFee(game.amount, slot.starts_at);
  const backText = fee > 0 ? `${formatRupees(game.amount - fee)} (${formatRupees(fee)} late-cancellation fee)` : amountText;
  const refundedText = formatRupees(game.amount - (game.cancel_fee ?? 0));

  // The text that goes into WhatsApp; the user picks the chat and taps send.
  const passText = [
    "LFG booking pass",
    slot.turf.name,
    `${formatDay(slot.starts_at)}, ${formatTimeRange(slot.starts_at, slot.ends_at)}`,
    `Code: ${game.code}`,
    `${game.spots} ${game.spots === 1 ? "player" : "players"} · ${amountText}`,
    `Directions: ${directionsUrl(slot.turf.lat, slot.turf.lng)}`,
    // Friends with the app tap this to add themselves ("I'm playing").
    ...(payer && game.spots > 1 ? [`Playing with me? Add yourself on LFG: ${claimLink(game.code)}`] : []),
  ].join("\n");

  async function handleCancel() {
    if (!game) return;
    setCancelling(true);
    setError(null);
    try {
      await cancelBooking(game.id);
      setGame({ ...game, status: "cancelled", payment_status: "refunded" });
      setJustCancelled(true);
      setConfirming(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't cancel.");
    } finally {
      setCancelling(false);
    }
  }

  // Host of an individual game: make it private, or open it again.
  async function handleLock(value: "open" | "private") {
    if (!game?.slot) return;
    const locked = value === "private";
    if ((game.slot.visibility === "locked") === locked) return;
    setLocking(true);
    setError(null);
    try {
      await setSlotLock(game.slot.id, locked);
      setGame({ ...game, slot: { ...game.slot, visibility: locked ? "locked" : "open" } });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't change that.");
    } finally {
      setLocking(false);
    }
  }

  // The ⋯ next to "Your rating": delete the comment or the whole review (it asks first).
  function reviewMenu(r: MyReview): MenuItem[] {
    const items: MenuItem[] = [];
    if (r.body) {
      items.push({
        label: "Delete comment",
        icon: "comment-remove-outline",
        confirm: "Delete your comment? Your stars and photos stay.",
        onPress: async () => {
          await removeReviewComment(r.id);
          setReview({ ...r, body: null });
        },
      });
    }
    items.push({
      label: "Delete review",
      icon: "trash-can-outline",
      confirm: "Delete your whole review, including its photos?",
      onPress: async () => {
        await deleteReview(r.id);
        setReview(null);
      },
    });
    return items;
  }

  // Tap one of your photos: view it big, with ⋯ -> Delete photo.
  function viewPhoto(r: MyReview, path: string) {
    setViewing({
      path,
      caption: "Your photo",
      onDelete: async () => {
        await removeReviewPhoto(r.id, path);
        setReview((current) => (current ? { ...current, photo_paths: current.photo_paths.filter((p) => p !== path) } : null));
      },
    });
  }

  async function handleLeave() {
    if (!game) return;
    setLeaving(true);
    setError(null);
    try {
      await leaveBookingSpot(game.id);
      router.back(); // it's no longer one of your games
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't leave this booking.");
      setLeaving(false);
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {!payer ? (
        <Appear index={0} style={styles.friendTag}>
          <MaterialCommunityIcons name="account-multiple-check" size={16} color={colors.onAccent} />
          <Text style={styles.friendTagText}>You joined this booking with its code</Text>
        </Appear>
      ) : null}
      <PrintReveal delayMs={150}>
        <View style={[styles.ticket, cancelled && styles.ticketCancelled]}>
          <Text style={styles.turf}>{slot.turf.name}</Text>
          <Text style={styles.when}>
            {formatDay(slot.starts_at)} · {formatTimeRange(slot.starts_at, slot.ends_at)}
          </Text>
          <Text style={styles.address}>{slot.turf.address}</Text>
          <GameRain turf={slot.turf} startsAt={slot.starts_at} long />

          <View style={styles.tear} />

          <Text style={styles.codeLabel}>BOOKING CODE</Text>
          <Text style={[styles.code, cancelled && styles.codeCancelled]} selectable>
            {game.code}
          </Text>
          <Text style={styles.muted}>
            {cancelled ? "This booking was cancelled and refunded." : "Show this at the turf. It works for everyone in this booking."}
          </Text>

          <View style={styles.tear} />

          <Row label="Booking" value={what} />
          <Row label="Players" value={String(game.spots)} />
          {payer ? <Row label={cancelled ? "Refunded" : "Paid"} value={cancelled ? refundedText : amountText} /> : null}
          <Row label="Status" value={cancelled ? "Cancelled" : group === "past" ? "Played" : "Confirmed"} />

          {cancelled ? <CancelledStamp animate={justCancelled} /> : null}
        </View>
      </PrintReveal>

      {!cancelled ? (
        <Appear index={2}>
          <WhosPlaying slotId={slot.id} />
        </Appear>
      ) : null}

      {/* Upcoming individual game: players needed, and (host only) lock / reopen it. */}
      {!cancelled && group === "upcoming" && slot.mode === "individual" ? (
        <Appear index={2} style={styles.reviewBox}>
          <NeededMeter count={slot.booked_count} needed={needed} startsAt={slot.starts_at} />
          {game.role === "host" && payer ? (
            <SegmentedControl
              label="Others can join?"
              options={[
                { value: "open", label: "Open to others" },
                { value: "private", label: "Private (lock)", disabled: slot.booked_count < needed },
              ]}
              value={slot.visibility === "locked" ? "private" : "open"}
              onChange={handleLock}
              hint={
                locking
                  ? "Saving..."
                  : slot.booked_count < needed
                    ? `You can lock it once ${needed} players are in.`
                    : slot.visibility === "locked"
                      ? "Private: nobody else can join."
                      : null
              }
            />
          ) : null}
        </Appear>
      ) : null}

      {!cancelled ? (
        <Appear index={3} style={styles.actions}>
          <PressableScale style={styles.navigate} onPress={() => openDirections(slot.turf.lat, slot.turf.lng)}>
            <MaterialCommunityIcons name="navigation-variant" size={20} color={colors.onAccent} />
            <Text style={styles.navigateText}>Navigate</Text>
          </PressableScale>
          {game.spots > 1 ? <ShareInLfgButton code={game.code} label="Share pass in LFG chat" /> : null}
          <ShareWhatsAppButton text={passText} label="Send to WhatsApp" />
          <PressableScale
            style={styles.stickerButton}
            onPress={() =>
              router.push({
                pathname: "/sticker",
                params: { kind: group === "past" ? "played" : "playing", bookingId: game.id },
              })
            }
          >
            <MaterialCommunityIcons name="star-four-points-outline" size={20} color={colors.accent} />
            <Text style={styles.stickerText}>{group === "past" ? "Share my game sticker" : 'Make an "I\'m playing" sticker'}</Text>
          </PressableScale>
        </Appear>
      ) : null}

      {/* After the game: rate the turf (optional), or see / delete your rating. */}
      {!cancelled && group === "past" ? (
        <Appear index={4} style={styles.reviewBox}>
          {review ? (
            <>
              {/* Like a post: title, stars and a ⋯ at the top right. */}
              <View style={styles.reviewTop}>
                <Text style={[styles.reviewTitle, styles.flex1]}>Your rating</Text>
                <Stars value={review.stars} size={20} />
                <MoreMenu items={reviewMenu(review)} />
              </View>
              {review.body ? (
                <Animated.View exiting={FadeOut.duration(200)}>
                  <Text style={styles.reviewBody}>{review.body}</Text>
                </Animated.View>
              ) : null}

              {/* Your photos: tap one to view it (its ⋯ has Delete photo). */}
              {review.photo_paths.length > 0 ? (
                <View style={styles.photoRow}>
                  {review.photo_paths.map((path) => (
                    <Animated.View key={path} exiting={FadeOut.duration(200)} style={styles.photoBox}>
                      <PressableScale onPress={() => viewPhoto(review, path)}>
                        <Image source={{ uri: mediaUrl(path) }} style={styles.photo} contentFit="cover" />
                      </PressableScale>
                    </Animated.View>
                  ))}
                </View>
              ) : null}
              <PhotoViewer photo={viewing} onClose={() => setViewing(null)} />
            </>
          ) : (
            <PressableScale
              style={styles.stickerButton}
              onPress={() => router.push({ pathname: "/review/[bookingId]", params: { bookingId: game.id } })}
            >
              <MaterialCommunityIcons name="star-outline" size={20} color={colors.accent} />
              <Text style={styles.stickerText}>Rate this turf</Text>
            </PressableScale>
          )}
        </Appear>
      ) : null}

      {/* Joined with the code: you can step out (your spot frees up for another friend). */}
      {!payer && !cancelled && group === "upcoming" ? (
        confirming ? (
          <Animated.View entering={FadeInDown.duration(240).easing(Easing.out(Easing.cubic))} style={styles.confirmBox}>
            <Text style={styles.confirmTitle}>Not playing after all?</Text>
            <Text style={styles.muted}>The game leaves your My games and the payer is told.</Text>
            <View style={styles.confirmButtons}>
              <View style={styles.flex1}>
                <PrimaryButton title="Stay in" variant="outline" onPress={() => setConfirming(false)} />
              </View>
              <View style={styles.flex1}>
                <PrimaryButton title="I'm not playing" onPress={handleLeave} loading={leaving} />
              </View>
            </View>
          </Animated.View>
        ) : (
          <Appear index={4}>
            <PressableScale style={styles.cancelLink} onPress={() => setConfirming(true)}>
              <MaterialCommunityIcons name="account-remove-outline" size={18} color={colors.danger} />
              <Text style={styles.cancelText}>I&apos;m not playing</Text>
            </PressableScale>
          </Appear>
        )
      ) : null}

      {/* Cancel (payer only): only while allowed; asks once before doing it. */}
      {payer && !cancelled && group === "upcoming" ? (
        allowed ? (
          confirming ? (
            <Animated.View entering={FadeInDown.duration(240).easing(Easing.out(Easing.cubic))} style={styles.confirmBox}>
              <Text style={styles.confirmTitle}>Cancel this booking?</Text>
              <Text style={styles.muted}>
                {slot.mode === "group" && game.role === "host"
                  ? `This cancels the whole game for everyone (they get full refunds). You get ${backText} back.`
                  : `You get ${backText} back and your spots are freed.`}
              </Text>
              <View style={styles.confirmButtons}>
                <View style={styles.flex1}>
                  <PrimaryButton title="Keep it" variant="outline" onPress={() => setConfirming(false)} />
                </View>
                <View style={styles.flex1}>
                  <PrimaryButton title="Yes, cancel" onPress={handleCancel} loading={cancelling} />
                </View>
              </View>
            </Animated.View>
          ) : (
            <Appear index={4}>
              <PressableScale style={styles.cancelLink} onPress={() => setConfirming(true)}>
                <MaterialCommunityIcons name="close-circle-outline" size={18} color={colors.danger} />
                <Text style={styles.cancelText}>Cancel booking</Text>
              </PressableScale>
              <Text style={styles.note}>
                {fee > 0
                  ? `Under 6 hours to go: cancelling now keeps a ${formatRupees(fee)} fee (15%).`
                  : "Free cancellation until 6 hours before the game. After that, a 15% fee."}
              </Text>
            </Appear>
          )
        ) : (
          <Text style={styles.note}>Cancelling closes 1 hour before the game.</Text>
        )
      ) : null}

      {error ? (
        <Animated.Text entering={FadeIn.duration(200)} style={styles.error}>
          {error}
        </Animated.Text>
      ) : null}
    </ScrollView>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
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
  },
  centre: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  friendTag: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "center",
    gap: spacing.xs,
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  friendTagText: {
    color: colors.onAccent,
    fontSize: fontSize.sm,
    fontWeight: "800",
  },
  ticket: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.lg,
    borderTopLeftRadius: 0, // flush with the printer slot
    borderTopRightRadius: 0,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  ticketCancelled: {
    opacity: 0.85,
  },
  turf: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: "900",
  },
  when: {
    color: colors.accent,
    fontSize: fontSize.md,
    fontWeight: "700",
  },
  address: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  tear: {
    borderTopColor: colors.border,
    borderTopWidth: 1.5,
    borderStyle: "dashed",
    marginVertical: spacing.sm,
  },
  codeLabel: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: "800",
    letterSpacing: 1.5,
  },
  code: {
    color: colors.accent,
    fontSize: 34,
    fontWeight: "900",
    letterSpacing: 2,
  },
  codeCancelled: {
    color: colors.textMuted,
    textDecorationLine: "line-through",
  },
  muted: {
    color: colors.textMuted,
    fontSize: fontSize.md,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  rowValue: {
    flexShrink: 1,
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "700",
    textAlign: "right",
  },
  actions: {
    gap: spacing.md,
  },
  navigate: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    paddingVertical: spacing.lg,
  },
  navigateText: {
    color: colors.onAccent,
    fontSize: fontSize.lg,
    fontWeight: "900",
  },
  stickerButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    borderColor: colors.accent,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingVertical: spacing.lg,
  },
  stickerText: {
    color: colors.accent,
    fontSize: fontSize.lg,
    fontWeight: "800",
  },
  reviewBox: {
    gap: spacing.sm,
  },
  reviewTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  reviewTitle: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "800",
  },
  reviewBody: {
    color: colors.text,
    fontSize: fontSize.md,
  },
  photoRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  photoBox: {
    width: 96,
    height: 96,
    borderRadius: radius.md,
    overflow: "hidden",
  },
  photo: {
    width: "100%",
    height: "100%",
  },
  cancelLink: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    paddingVertical: spacing.md,
  },
  cancelText: {
    color: colors.danger,
    fontSize: fontSize.md,
    fontWeight: "700",
  },
  confirmBox: {
    backgroundColor: colors.card,
    borderColor: colors.danger,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  confirmTitle: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "800",
  },
  confirmButtons: {
    flexDirection: "row",
    gap: spacing.md,
  },
  flex1: {
    flex: 1,
  },
  note: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    textAlign: "center",
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.md,
    textAlign: "center",
  },
});
