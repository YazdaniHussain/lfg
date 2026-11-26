import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { StyleSheet, Text, View } from "react-native";

export default function Index() {
  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style="light" />

      <Text style={styles.logo}>LFG</Text>
      <Text style={styles.title}>Looking For Game</Text>
      <Text style={styles.tagline}>Find players. Split the turf.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0B0B0B",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  logo: {
    color: "#C6FF00",
    fontSize: 96,
    fontWeight: "900",
    letterSpacing: 4,
  },
  title: {
    color: "#FFFFFF",
    fontSize: 22,
    fontWeight: "700",
    marginTop: 4,
  },
  tagline: {
    color: "#8A8A8A",
    fontSize: 16,
    marginTop: 12,
  },
});
