import { router, Stack, type Href } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { FadeOut } from "react-native-reanimated";

import { IntroSplash } from "@/components/intro/intro-splash";
import { ZoomTransitionProvider } from "@/components/zoom-transition";
import { AppIconProvider } from "@/lib/app-icon";
import { CallProvider } from "@/lib/calls";
import { sendRefundsNow } from "@/lib/payments";
import { listenForPushTaps, registerForPush } from "@/lib/push";
import { ChatProvider } from "@/lib/chat";
import { readPendingCapture } from "@/lib/pending-capture";
import { colors, isLightTheme } from "@/constants/theme";
import { AuthProvider, useAuth } from "@/lib/auth";
import { NotificationsProvider } from "@/lib/notifications";
import { useWebTitle } from "@/lib/use-web-title";

export default function RootLayout() {
  useWebTitle(); // browser tab says "LFG"
  return (
    // Needed for swipe gestures (swipe a message to reply).
    <GestureHandlerRootView style={styles.root}>
      <AuthProvider>
        <StatusBar style={isLightTheme ? "dark" : "light"} />
        {/* Live unread count + the banner that slides in when one arrives. */}
        <NotificationsProvider>
          {/* Draws the "icon grows into the next screen" effect above every screen. */}
          <ZoomTransitionProvider>
            {/* The chosen app icon (☰ -> App icon): browser tab icon + Welcome screen. */}
            <AppIconProvider>
              {/* Live count of unread chats + requests (the badge on the Chats tab). */}
              <ChatProvider>
                <CallProvider>
                  <RootNavigator />
                </CallProvider>
              </ChatProvider>
            </AppIconProvider>
          </ZoomTransitionProvider>
        </NotificationsProvider>
      </AuthProvider>
    </GestureHandlerRootView>
  );
}

// Web: is this the /pay page (Razorpay checkout opened from the phone app)?
function isPaymentPage() {
  return Platform.OS === "web" && typeof window !== "undefined" && window.location.pathname.startsWith("/pay");
}

function RootNavigator() {
  const { session, ready, isGuest } = useAuth();

  // The intro (cricket -> football -> badminton -> LFG) plays on app start.
  // It stays until BOTH the animation has ended AND we know if a login was
  // saved (ready), so the welcome screen never flashes for a logged-in user.
  // Then it fades away, showing the app that loaded underneath.
  // Android closed the app while the camera was open (to free memory)? Then
  // skip the intro and go straight back to that chat to finish the photo.
  const [pendingCapture] = useState(() => readPendingCapture());
  // The secure payment page (/pay, opened from the phone app) skips it too.
  const [introEnded, setIntroEnded] = useState(() => pendingCapture !== null || isPaymentPage());
  useEffect(() => {
    if (!ready || !session || !pendingCapture) return;
    const timer = setTimeout(
      () => router.push({ pathname: "/chat/[id]", params: { id: pendingCapture.conversationId, resume: pendingCapture.kind } }),
      300 // let the navigator finish mounting first
    );
    return () => clearTimeout(timer);
  }, [ready, session, pendingCapture]);
  // Logged in: send any refunds waiting in the queue (cancelled games,
  // called-off games) and pick up payments the app didn't get to confirm.
  const userId = session?.user.id;
  useEffect(() => {
    if (userId) sendRefundsNow();
  }, [userId]);
  // Push notifications (installable app only): this phone gets the logged-in
  // account's pushes (again after switching account); a tapped push opens its screen.
  useEffect(() => {
    if (userId) registerForPush().catch(() => undefined);
  }, [userId]);
  useEffect(() => listenForPushTaps(), []);
  const onIntroEnded = useCallback(() => setIntroEnded(true), []);
  const showIntro = !(introEnded && ready);

  const signedIn = session !== null;

  return (
    <View style={styles.root}>
      {ready ? <AppStack signedIn={signedIn} isGuest={isGuest} /> : null}
      {showIntro ? (
        <Animated.View exiting={FadeOut.duration(450)} style={styles.overlay}>
          <IntroSplash onFinished={onIntroEnded} />
        </Animated.View>
      ) : null}
    </View>
  );
}

// All the app's screens (the same Stack as before, now in its own function).
function AppStack({ signedIn, isGuest }: { signedIn: boolean; isGuest: boolean }) {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.text,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.background },
        // New screens slide in from the right (on iOS this is the normal push).
        animation: "slide_from_right",
      }}
    >
      {/* Tabs: for logged-in users and guests who chose "browse turfs".
          redirectTo: anyone else opening "/" goes to Welcome. Without it the
          router picked some other open screen (the web showed Login, then Find). */}
      <Stack.Protected guard={signedIn || isGuest} redirectTo="/welcome">
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      </Stack.Protected>

      {/* Welcome: only for logged-out users who haven't chosen to browse. */}
      <Stack.Protected guard={!signedIn && !isGuest} redirectTo={"/" as Href}>
        <Stack.Screen name="welcome" options={{ headerShown: false, animation: "fade" }} />
      </Stack.Protected>

      {/* Always reachable. Book/join check for a login themselves.
          Account screens rise up from the bottom, with an empty top bar (the big header says it all). */}
      <Stack.Screen name="login" options={{ title: "", animation: "fade_from_bottom" }} />
      <Stack.Screen name="signup/player" options={{ title: "", animation: "fade_from_bottom" }} />
      <Stack.Screen name="signup/owner" options={{ title: "", animation: "fade_from_bottom" }} />
      {/* Fade, so the zooming sport icon dissolves straight into the turf page. */}
      <Stack.Screen name="turf/[id]" options={{ title: "Turf", animation: "fade" }} />
      <Stack.Screen name="book/[slotId]" options={{ title: "Book" }} />
      <Stack.Screen name="join/[slotId]" options={{ title: "Join" }} />
      <Stack.Screen name="notifications" options={{ title: "Notifications" }} />
      <Stack.Screen name="chat/[id]" options={{ title: "Chat" }} />
      <Stack.Screen name="chat-info/[id]" options={{ title: "Chat details", animation: "fade_from_bottom" }} />
      <Stack.Screen name="hidden-chats" options={{ title: "Hidden chats" }} />
      <Stack.Screen name="chat-settings" options={{ title: "Chat settings" }} />
      <Stack.Screen name="blocked" options={{ title: "Blocked accounts" }} />
      <Stack.Screen name="story/new" options={{ title: "New story", animation: "fade_from_bottom" }} />
      <Stack.Screen name="story/[userId]" options={{ headerShown: false, animation: "fade", presentation: "fullScreenModal" }} />
      <Stack.Screen name="story-lists" options={{ title: "Story lists" }} />
      <Stack.Screen name="story-archive" options={{ title: "My story archive" }} />
      <Stack.Screen name="post/new" options={{ title: "New post", animation: "fade_from_bottom" }} />
      <Stack.Screen name="post/[id]" options={{ title: "Post", animation: "fade_from_bottom" }} />
      <Stack.Screen name="feed" options={{ title: "Feed" }} />
      <Stack.Screen name="privacy" options={{ title: "Privacy policy" }} />
      <Stack.Screen name="delete-account" options={{ title: "Delete account", animation: "fade_from_bottom" }} />
      <Stack.Screen name="new-group" options={{ title: "New group", animation: "fade_from_bottom" }} />
      <Stack.Screen name="group-invite/[code]" options={{ title: "Group invite", animation: "fade_from_bottom" }} />
      <Stack.Screen name="pay" options={{ title: "Secure payment", headerShown: false, animation: "fade" }} />
      <Stack.Screen name="pay-return" options={{ headerShown: false, animation: "none" }} />
      <Stack.Screen name="new-chat" options={{ title: "New message", animation: "fade_from_bottom" }} />
      <Stack.Screen name="huddle/new" options={{ title: "Start a Huddle", animation: "fade_from_bottom" }} />
      <Stack.Screen name="share" options={{ title: "Share in LFG", animation: "fade_from_bottom" }} />
      <Stack.Screen name="edit-profile" options={{ title: "Edit profile" }} />
      <Stack.Screen name="app-icon" options={{ title: "App icon", animation: "fade_from_bottom" }} />
      <Stack.Screen name="list-turf" options={{ title: "List a turf", animation: "fade_from_bottom" }} />
      <Stack.Screen name="owner-turf/[id]" options={{ title: "My turf" }} />
      <Stack.Screen name="edit-turf/[id]" options={{ title: "Edit prices & photos", animation: "fade_from_bottom" }} />
      <Stack.Screen name="close-turf/[id]" options={{ title: "Close the turf", animation: "fade_from_bottom" }} />
      <Stack.Screen name="tournament/[id]" options={{ title: "Tournament", animation: "fade" }} />
      <Stack.Screen name="find" options={{ title: "Find a game", animation: "fade_from_bottom" }} />
      <Stack.Screen name="book-hours" options={{ title: "Book hours" }} />
      <Stack.Screen name="owner/[id]" options={{ title: "Turf owner" }} />
      <Stack.Screen name="post-update/[turfId]" options={{ title: "Post an update", animation: "fade_from_bottom" }} />
      <Stack.Screen name="follows/[username]" options={{ title: "Followers" }} />
      <Stack.Screen name="create-tournament/[turfId]" options={{ title: "Create tournament", animation: "fade_from_bottom" }} />
      <Stack.Screen name="pass/[bookingId]" options={{ title: "Booking pass" }} />
      <Stack.Screen name="claim/[code]" options={{ title: "Join a booking", animation: "fade_from_bottom" }} />
      <Stack.Screen name="search" options={{ title: "Find players", animation: "fade_from_bottom" }} />
      <Stack.Screen name="u/[username]" options={{ title: "Profile" }} />
      <Stack.Screen name="sticker" options={{ title: "Your sticker", animation: "fade_from_bottom" }} />
      <Stack.Screen name="review/[bookingId]" options={{ title: "Rate this turf", animation: "fade_from_bottom" }} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  overlay: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
});
