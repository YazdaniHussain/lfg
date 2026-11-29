// Small vibrations on phones (no-op on web): a light tap when you press Pay,
// a "success" buzz when a booking / join / registration goes through.
import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

const onPhone = Platform.OS !== "web";

export function tapLight() {
  if (onPhone) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

export function buzzSuccess() {
  if (onPhone) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}
