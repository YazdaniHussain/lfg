import { router, Stack } from "expo-router";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

import { colors, fontSize, radius, spacing } from "@/constants/theme";
import { useAuth } from "@/lib/auth";

// Where people can write to us (set EXPO_PUBLIC_SUPPORT_EMAIL in .env; no
// personal address is written into the code).
const SUPPORT_EMAIL = process.env.EXPO_PUBLIC_SUPPORT_EMAIL ?? "";
const UPDATED = "4 December 2026";

const SECTIONS: { title: string; lines: string[] }[] = [
  {
    title: "What we collect",
    lines: [
      "Account: your name, email and password (stored only as a secure hash by our login provider). Players: a username and gender (used only for men-only / women-only games, never shown). Owners: a mobile number (never shown to players).",
      "What you add: profile photo and bio, posts, stories, comments, reviews and their photos, chats (text, photos, videos, voice notes, files, drawings) and bookings.",
      "Turf owners: turf details, photos and a trade licence. The licence is kept in a private store; only you can open it, through links that expire after 60 seconds, and only the last 4 digits of its number are ever shown.",
      "Location: used on your phone to sort nearby turfs. It is sent only when you choose to share it in a chat or place a turf's pin.",
    ],
  },
  {
    title: "Who sees what",
    lines: [
      "Public profiles show your username, photo, bio, stats and turf photos; a private account shows only your username and photo. Your email, phone number and gender are never shown to other people.",
      "Stories and posts are shown to the people you choose (followers, people you follow or a list). A private account's posts are seen only by its followers.",
      "Chats are seen only by the people in them. Turf owners see the username and full name of who booked their turf, never phone numbers or emails.",
    ],
  },
  {
    title: "Services we use",
    lines: [
      "Supabase (database, login, files, live updates) hosts LFG's data.",
      "Razorpay handles payments; we never see or store your card or UPI details.",
      "Groq reads an owner's licence photo for the automatic document check; only the result (matches or not) is kept.",
      "Open-Meteo gives the chance of rain at outdoor turfs; only the turf's location is sent, never yours.",
      "Phone notifications are delivered through Expo's push service and Google Firebase (Android) to the phones you're logged in on.",
      "GIPHY powers GIF and sticker search. Story music comes from Audius and timed lyrics from LRCLIB (searched through our server; only the search words and song names are sent). Voice and video calls connect through Cloudflare or Metered relay servers when they're set up (then people don't learn each other's IP address), otherwise directly using Google's connection service. Maps are shown with Google / Apple Maps and OpenStreetMap.",
    ],
  },
  {
    title: "How long we keep it",
    lines: [
      "Stories: 1 to 24 hours (you choose). Story drafts: 7 days. Chat drawings: 24 hours. Disappearing messages: the time set in the chat.",
      "Everything else until you delete it, or delete your account.",
    ],
  },
  {
    title: "Your choices",
    lines: [
      "Edit or delete your posts, stories, comments, reviews and messages at any time. Make your account private. Block and report people or content.",
      "Delete your account from ☰ menu -> Delete account. Your profile, posts, stories, chats, reviews and files are deleted. Past bookings and payments are kept without your name, because turf owners need them for their accounts.",
    ],
  },
  {
    title: "Children",
    lines: ["LFG is not meant for children under 13."],
  },
];

// The privacy policy (also at /privacy on the website, for the app stores).
export default function PrivacyScreen() {
  const { session } = useAuth();
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: "Privacy policy" }} />
      <Text style={styles.title}>LFG privacy policy</Text>
      <Text style={styles.muted}>Last updated {UPDATED}</Text>
      {SECTIONS.map((sec, i) => (
        <Animated.View key={sec.title} entering={FadeInDown.delay(i * 50).duration(220)} style={styles.card}>
          <Text style={styles.heading}>{sec.title}</Text>
          {sec.lines.map((l) => (
            <Text key={l} style={styles.line}>
              • {l}
            </Text>
          ))}
        </Animated.View>
      ))}
      {SUPPORT_EMAIL ? (
        <Pressable onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)}>
          <Text style={styles.link}>Questions? Write to {SUPPORT_EMAIL}</Text>
        </Pressable>
      ) : null}
      {session ? (
        <Pressable onPress={() => router.push("/delete-account")} style={styles.deleteRow}>
          <Text style={styles.deleteText}>Delete my account</Text>
        </Pressable>
      ) : null}
      <View style={styles.bottom} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.xxl,
    fontWeight: "900",
  },
  muted: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 6,
  },
  heading: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: "900",
  },
  line: {
    color: colors.text,
    fontSize: fontSize.sm,
    lineHeight: 20,
  },
  link: {
    color: colors.accent,
    fontWeight: "800",
    textAlign: "center",
  },
  deleteRow: {
    alignItems: "center",
    paddingVertical: spacing.sm,
  },
  deleteText: {
    color: colors.danger,
    fontWeight: "800",
  },
  bottom: {
    height: spacing.xl,
  },
});
