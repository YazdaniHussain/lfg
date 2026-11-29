import { RefreshControl } from "react-native";

import { colors } from "@/constants/theme";

// Pull-to-refresh in the app's colours. A plain function (not a component),
// because lists need the RefreshControl element itself.
export function limeRefresh(refreshing: boolean, onRefresh: () => void) {
  return (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={onRefresh}
      tintColor={colors.accent} // iOS spinner
      colors={[colors.accent]} // Android spinner
      progressBackgroundColor={colors.card}
    />
  );
}
