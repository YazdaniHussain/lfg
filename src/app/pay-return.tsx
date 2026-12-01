import { router } from "expo-router";
import { useEffect } from "react";
import { View } from "react-native";

import { colors } from "@/constants/theme";

// The payment page sends the result back to the app through this link
// (lfg://pay-return?...). The in-app browser hands the result to the screen
// that is paying; this route only has to step out of the way.
export default function PayReturn() {
  useEffect(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }, []);
  return <View style={{ flex: 1, backgroundColor: colors.background }} />;
}
