import { MaterialCommunityIcons } from "@expo/vector-icons";
import { StyleSheet, Text } from "react-native";

import { PressableScale } from "@/components/pressable-scale";
import { fontSize, radius, spacing } from "@/constants/theme";
import { shareToWhatsApp } from "@/lib/share";

const WHATSAPP_GREEN = "#25D366";

// Green "Share to WhatsApp" button. Opens WhatsApp with `text` typed in.
export function ShareWhatsAppButton({ text, label = "Share to WhatsApp" }: { text: string; label?: string }) {
  return (
    <PressableScale style={styles.button} onPress={() => shareToWhatsApp(text)}>
      <MaterialCommunityIcons name="whatsapp" size={22} color="#FFFFFF" />
      <Text style={styles.text}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    backgroundColor: WHATSAPP_GREEN,
    borderRadius: radius.pill,
    paddingVertical: spacing.lg,
  },
  text: {
    color: "#FFFFFF",
    fontSize: fontSize.lg,
    fontWeight: "800",
  },
});
