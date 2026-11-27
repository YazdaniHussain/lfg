import { StyleSheet, View } from "react-native";
import MapView, { Marker } from "react-native-maps";

import { ZOOM, type TurfMapProps } from "@/components/map/types";
import { colors } from "@/constants/theme";

// Phones (Android + iPhone): react-native-maps uses Google Maps on Android and
// Apple Maps on iOS. Works in Expo Go. The browser uses turf-map.web.tsx instead.
export function TurfMap({
  center,
  zoom = "area",
  markers,
  selectedId,
  userLocation,
  onMarkerPress,
  onMapPress,
  draggablePin,
  onPinMove,
  interactive = true,
}: TurfMapProps) {
  const delta = ZOOM[zoom].delta;

  return (
    <MapView
      style={StyleSheet.absoluteFill}
      initialRegion={{
        latitude: center.lat,
        longitude: center.lng,
        latitudeDelta: delta,
        longitudeDelta: delta,
      }}
      userInterfaceStyle="dark" // iOS: dark Apple Maps
      customMapStyle={DARK_MAP_STYLE} // Android: dark Google Maps
      scrollEnabled={interactive}
      zoomEnabled={interactive}
      rotateEnabled={false}
      pitchEnabled={false}
      toolbarEnabled={false}
      onPress={(e) => {
        // A press on a marker also reaches the map; only react to empty space.
        if (e.nativeEvent.action !== "marker-press") onMapPress?.();
      }}
    >
      {markers.map((marker) => {
        const selected = marker.id === selectedId;
        return (
          <Marker
            key={marker.id}
            coordinate={{ latitude: marker.lat, longitude: marker.lng }}
            onPress={() => onMarkerPress?.(marker.id)}
            anchor={{ x: 0.5, y: 0.5 }}
            tracksViewChanges={false} // the dot never changes on its own: draw it once
          >
            {/* key: a new view when selection changes, so the size change is redrawn. */}
            <View key={selected ? "on" : "off"} style={[styles.pin, selected && styles.pinSelected]} />
          </Marker>
        );
      })}

      {userLocation ? (
        <Marker
          coordinate={{ latitude: userLocation.lat, longitude: userLocation.lng }}
          anchor={{ x: 0.5, y: 0.5 }}
          tracksViewChanges={false}
        >
          <View style={styles.userDot} />
        </Marker>
      ) : null}

      {draggablePin ? (
        <Marker
          coordinate={{ latitude: draggablePin.lat, longitude: draggablePin.lng }}
          draggable
          pinColor={colors.accent}
          onDragEnd={(e) =>
            onPinMove?.({
              lat: e.nativeEvent.coordinate.latitude,
              lng: e.nativeEvent.coordinate.longitude,
            })
          }
        />
      ) : null}
    </MapView>
  );
}

const styles = StyleSheet.create({
  pin: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.accent,
    borderWidth: 3,
    borderColor: colors.background,
  },
  pinSelected: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 4,
  },
  userDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#3B82F6",
    borderWidth: 3,
    borderColor: "#FFFFFF",
  },
});

// A short dark style for Google Maps (Android), matching the app's colours.
const DARK_MAP_STYLE = [
  { elementType: "geometry", stylers: [{ color: "#1d1d1d" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#8a8a8a" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#0b0b0b" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#2c2c2c" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#0e1626" }] },
  { featureType: "poi", stylers: [{ visibility: "off" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
];
