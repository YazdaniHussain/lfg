import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, Text } from "react-native";

import { PressableScale } from "@/components/pressable-scale";
import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";
import { useCalls } from "@/lib/calls";
import { openChatWithOwner, openChatWithPlayer, openTurfChat } from "@/lib/chat";

type Target = { username: string } | { ownerId: string } | { turfId: string };

// "Message" on a player's profile, an owner's page or a turf page: opens
// (or reopens) your chat with them. Logged-out visitors go to Login first.
export function MessageButton({ to, compact }: { to: Target; compact?: boolean }) {
  const { session } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function open() {
    if (!session) {
      router.push("/login");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const id =
        "username" in to
          ? await openChatWithPlayer(to.username)
          : "ownerId" in to
            ? await openChatWithOwner(to.ownerId)
            : await openTurfChat(to.turfId);
      router.push({ pathname: "/chat/[id]", params: { id } });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't open the chat.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PressableScale style={[styles.button, compact && styles.compact]} onPress={open} disabled={busy} accessibilityLabel="Message">
        {busy ? (
          <ActivityIndicator size="small" color={colors.accent} />
        ) : (
          <MaterialCommunityIcons name="message-text-outline" size={18} color={colors.accent} />
        )}
        <Text style={styles.text}>Message</Text>
      </PressableScale>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </>
  );
}

// "Call owner" on a turf page: an in-app voice call through the turf chat.
// Neither side ever sees the other's phone number.
export function CallOwnerButton({ turfId }: { turfId: string }) {
  const { session } = useAuth();
  const { callTurfOwner } = useCalls();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function call() {
    if (!session) {
      router.push("/login");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await callTurfOwner(turfId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't start the call.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PressableScale style={[styles.button, styles.compact]} onPress={call} disabled={busy} accessibilityLabel="Call the owner">
        {busy ? (
          <ActivityIndicator size="small" color={colors.accent} />
        ) : (
          <MaterialCommunityIcons name="phone-outline" size={18} color={colors.accent} />
        )}
        <Text style={styles.text}>Call</Text>
      </PressableScale>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </>
  );
}

// "Share in LFG": send your booking pass or a tournament to friends' chats.
export function ShareInLfgButton({ code, tournamentId, label }: { code?: string; tournamentId?: string; label?: string }) {
  return (
    <PressableScale
      style={[styles.button, styles.wide]}
      onPress={() => router.push({ pathname: "/share", params: code ? { code } : { tournament: tournamentId ?? "" } })}
    >
      <MaterialCommunityIcons name="send-circle-outline" size={20} color={colors.accent} />
      <Text style={styles.text}>{label ?? "Share in LFG chat"}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "flex-start",
    gap: spacing.xs,
    borderColor: colors.accent,
    borderWidth: 1.5,
    borderRadius: radius.pill,
    paddingVertical: 8,
    paddingHorizontal: spacing.lg,
  },
  compact: {
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
  },
  wide: {
    alignSelf: "stretch",
    paddingVertical: spacing.md,
  },
  text: {
    color: colors.accent,
    fontSize: fontSize.sm,
    fontWeight: "800",
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.sm,
  },
});
