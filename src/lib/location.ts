import * as Location from "expo-location";
import { Platform } from "react-native";

export type UserLocation = {
  lat: number;
  lng: number;
  isFallback: boolean; // true = we couldn't get the real location
};

const ANANTAPUR_CENTRE: UserLocation = { lat: 14.6819, lng: 77.6006, isFallback: true };
const TIMEOUT_MS = 12000;
const LAST_KNOWN_MAX_AGE_MS = 10 * 60 * 1000; // a fix from the last 10 minutes is good enough

async function askForLocation(precise: boolean): Promise<UserLocation> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== "granted") {
    return ANANTAPUR_CENTRE;
  }

  // Android: if the phone's Location switch is off, permission alone isn't
  // enough. This shows the system "Turn on location?" dialog.
  if (Platform.OS === "android") {
    try {
      if (!(await Location.hasServicesEnabledAsync())) await Location.enableNetworkProviderAsync();
    } catch {
      // they said no: we fall back below
    }
  }

  // Fast path: the phone usually remembers a recent position (instant, works
  // indoors). A fresh GPS fix indoors (e.g. at home) can take a long time.
  if (!precise) {
    try {
      const last = await Location.getLastKnownPositionAsync({ maxAge: LAST_KNOWN_MAX_AGE_MS });
      if (last) return { lat: last.coords.latitude, lng: last.coords.longitude, isFallback: false };
    } catch {
      // not available (e.g. some browsers): ask for a fresh one
    }
  }

  const position = await Location.getCurrentPositionAsync({
    // Balanced (Wi-Fi / mobile network) is enough for distances: faster indoors,
    // saves battery. Placing a turf's pin needs the exact spot.
    accuracy: precise ? Location.Accuracy.High : Location.Accuracy.Balanced,
  });
  return { lat: position.coords.latitude, lng: position.coords.longitude, isFallback: false };
}

// Never throws: if permission is denied, GPS fails, or it takes too long,
// we fall back to Anantapur centre so the list still loads.
// precise: a fresh, exact fix (owner placing the turf's pin), never a remembered one.
export async function getUserLocation({ precise = false }: { precise?: boolean } = {}): Promise<UserLocation> {
  const timeout = new Promise<UserLocation>((resolve) =>
    setTimeout(() => resolve(ANANTAPUR_CENTRE), TIMEOUT_MS)
  );
  try {
    return await Promise.race([askForLocation(precise), timeout]);
  } catch {
    return ANANTAPUR_CENTRE;
  }
}

// Keeps the blue dot live: calls onMove with each new position (every ~30 m).
// Only if location permission was already given (it never asks).
// Returns a function that stops watching.
export async function watchUserLocation(onMove: (lat: number, lng: number) => void): Promise<() => void> {
  try {
    const { status } = await Location.getForegroundPermissionsAsync();
    if (status !== "granted") return () => {};
    const sub = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.Balanced, distanceInterval: 30 },
      (p) => onMove(p.coords.latitude, p.coords.longitude)
    );
    return () => sub.remove();
  } catch {
    return () => {};
  }
}
