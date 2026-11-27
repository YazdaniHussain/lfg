import * as Location from "expo-location";

export type UserLocation = {
  lat: number;
  lng: number;
  isFallback: boolean; // true = we couldn't get the real location
};

const ANANTAPUR_CENTRE: UserLocation = { lat: 14.6819, lng: 77.6006, isFallback: true };
const TIMEOUT_MS = 8000;

async function askForLocation(): Promise<UserLocation> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== "granted") {
    return ANANTAPUR_CENTRE;
  }
  const position = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Balanced, // city-level is enough; faster and saves battery
  });
  return { lat: position.coords.latitude, lng: position.coords.longitude, isFallback: false };
}

// Never throws: if permission is denied, GPS fails, or it takes too long,
// we fall back to Anantapur centre so the list still loads.
export async function getUserLocation(): Promise<UserLocation> {
  const timeout = new Promise<UserLocation>((resolve) =>
    setTimeout(() => resolve(ANANTAPUR_CENTRE), TIMEOUT_MS)
  );
  try {
    return await Promise.race([askForLocation(), timeout]);
  } catch {
    return ANANTAPUR_CENTRE;
  }
}
