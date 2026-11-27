import { MaterialCommunityIcons } from "@expo/vector-icons";
import { StyleSheet, View } from "react-native";

import { colors } from "@/constants/theme";

// Five small stars for a rating like 4.3 (full, half or empty each).
export function Stars({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <View style={styles.row} accessibilityLabel={`${value} out of 5 stars`}>
      {[0, 1, 2, 3, 4].map((i) => {
        const name = value >= i + 0.75 ? "star" : value >= i + 0.25 ? "star-half-full" : "star-outline";
        return (
          <MaterialCommunityIcons
            key={i}
            name={name}
            size={size}
            color={name === "star-outline" ? colors.textMuted : colors.accent}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
  },
});
