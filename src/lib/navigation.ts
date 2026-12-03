import { Linking, Platform } from "react-native";

// Turn-by-turn directions are handed off to the phone's own maps app; LFG
// never draws routes itself.
//   iPhone:          Apple Maps   (maps.apple.com links open the Maps app)
//   Android and web: Google Maps  (the official "directions" link; Android opens
//                    the Google Maps app, a computer opens maps in the browser)
export function directionsUrl(lat: number, lng: number): string {
  const destination = `${lat},${lng}`;
  if (Platform.OS === "ios") {
    return `https://maps.apple.com/?daddr=${destination}&dirflg=d`; // d = driving
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${destination}&travelmode=driving`;
}

export async function openDirections(lat: number, lng: number): Promise<void> {
  const url = directionsUrl(lat, lng);
  if (Platform.OS === "web") {
    window.open(url, "_blank", "noopener"); // new tab, so LFG stays open
    return;
  }
  await Linking.openURL(url);
}

// Show a place (not directions): a shared chat location.
export async function openPlace(lat: number, lng: number): Promise<void> {
  const url =
    Platform.OS === "ios" ? `https://maps.apple.com/?q=${lat},${lng}` : `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  if (Platform.OS === "web") {
    window.open(url, "_blank", "noopener");
    return;
  }
  await Linking.openURL(url);
}
