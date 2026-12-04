// Phone push notifications (067). Works in the installable app (APK / iPhone
// build), not in Expo Go (Expo removed remote push from it) and not on web
// (push.web.ts). The database sends the pushes; the app only:
//  1. asks permission and gets this phone's Expo push token,
//  2. tells the database the token belongs to the account logged in now,
//  3. opens the right screen when a push is tapped,
//  4. forgets the token when you log out.

import Constants, { ExecutionEnvironment } from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { router, type Href } from "expo-router";
import { Platform } from "react-native";

import { supabase } from "@/lib/supabase";

let currentToken: string | null = null;

// Expo Go and simulators can't get push tokens.
export const pushPossible = () => Device.isDevice && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

// While the app is open, the in-app banner / live chat already shows things:
// no system pop-up on top (it still lands in the notification list).
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: false,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

// Android groups pushes into channels (each with its own sound / importance in
// the phone's settings). The database picks one per push.
async function makeChannels() {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync("default", {
    name: "Games and updates",
    importance: AndroidImportance.HIGH,
    lightColor: "#C6FF00",
  });
  await Notifications.setNotificationChannelAsync("messages", {
    name: "Chat messages",
    importance: AndroidImportance.HIGH,
    lightColor: "#C6FF00",
  });
  await Notifications.setNotificationChannelAsync("calls", {
    name: "Calls",
    importance: AndroidImportance.MAX,
    vibrationPattern: [0, 400, 300, 400, 300, 400],
    lightColor: "#C6FF00",
  });
}

// After logging in (or switching account): this phone now gets my pushes.
// Quietly does nothing where push isn't possible or permission is refused.
export async function registerForPush(): Promise<void> {
  if (!pushPossible()) return;
  await makeChannels();
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== "granted") return;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  currentToken = token;
  await supabase.rpc("register_push_token", { p_token: token, p_platform: Platform.OS === "ios" ? "ios" : "android" });
}

// Before logging out: this phone stops getting this account's pushes.
export async function unregisterPush(): Promise<void> {
  if (!currentToken) return;
  await supabase.rpc("unregister_push_token", { p_token: currentToken });
  currentToken = null;
}

// Tapping a push opens the screen it's about (also when it started the app).
export function listenForPushTaps(): () => void {
  const open = (response: Notifications.NotificationResponse | null) => {
    const link = response?.notification.request.content.data?.link;
    if (typeof link === "string" && link.startsWith("/")) router.push(link as Href);
  };
  Notifications.getLastNotificationResponseAsync().then(open);
  const sub = Notifications.addNotificationResponseReceivedListener(open);
  return () => sub.remove();
}
