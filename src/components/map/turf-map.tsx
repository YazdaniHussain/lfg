import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { StyleSheet, Text, View } from "react-native";
import MapView, { Marker } from "react-native-maps";

import { ZOOM, type MarkerHighlight, type TurfMapProps } from "@/components/map/types";
import { colors, isLightTheme } from "@/constants/theme";

type IconName = ComponentProps<typeof MaterialCommunityIcons>["name"];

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
  const mapRef = useRef<MapView>(null);

  // initialRegion is only read once: glide to a new centre when it changes
  // (e.g. your real location arrives after the map opened).
  useEffect(() => {
    mapRef.current?.animateToRegion(
      { latitude: center.lat, longitude: center.lng, latitudeDelta: delta, longitudeDelta: delta },
      500
    );
  }, [center.lat, center.lng, delta]);

  return (
    <MapView
      ref={mapRef}
      style={StyleSheet.absoluteFill}
      initialRegion={{
        latitude: center.lat,
        longitude: center.lng,
        latitudeDelta: delta,
        longitudeDelta: delta,
      }}
      userInterfaceStyle={isLightTheme ? "light" : "dark"} // iOS: Apple Maps follows the app theme
      customMapStyle={isLightTheme ? [] : DARK_MAP_STYLE} // Android: dark Google Maps on dark themes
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
        if (marker.highlight) {
          return (
            <PlanMarker
              key={marker.id}
              lat={marker.lat}
              lng={marker.lng}
              highlight={marker.highlight}
              selected={selected}
              onPress={() => onMarkerPress?.(marker.id)}
            />
          );
        }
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
          zIndex={1000} // always on top
        >
          <View style={styles.userHalo}>
            <View style={styles.userDot} />
          </View>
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

// A turf you're going to: big pin with the sport icon, a badge (ticket for a
// booking, trophy for a tournament) and when ("Sat 6 PM") underneath.
function PlanMarker(props: {
  lat: number;
  lng: number;
  highlight: MarkerHighlight;
  selected: boolean;
  onPress: () => void;
}) {
  const { lat, lng, highlight, selected, onPress } = props;
  const tournament = highlight.kind === "tournament";

  // Markers are drawn into a picture once; icons from a font may not be ready
  // on the very first draw (Android), so keep redrawing for a moment.
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), 1200);
    return () => clearTimeout(timer);
  }, []);

  return (
    <Marker
      coordinate={{ latitude: lat, longitude: lng }}
      onPress={onPress}
      anchor={{ x: 0.5, y: PLAN_ANCHOR_Y }}
      tracksViewChanges={!settled}
      zIndex={selected ? 900 : 800} // above ordinary turf dots
    >
      <View key={selected ? "on" : "off"} style={styles.planWrap}>
        <View style={[styles.planHalo, selected && styles.planHaloSelected]}>
          <View style={[styles.planPin, tournament ? styles.planPinTournament : styles.planPinBooking]}>
            <MaterialCommunityIcons
              name={highlight.icon as IconName}
              size={22}
              color={tournament ? colors.accent : colors.onAccent}
            />
          </View>
          <View style={[styles.planBadge, tournament && styles.planBadgeTournament]}>
            <MaterialCommunityIcons
              name={tournament ? "trophy" : "ticket-confirmation"}
              size={11}
              color={tournament ? colors.onAccent : colors.accent}
            />
          </View>
        </View>
        <View style={[styles.planLabel, tournament && styles.planLabelTournament]}>
          <Text style={[styles.planLabelText, tournament && styles.planLabelTextTournament]} numberOfLines={1}>
            {highlight.label}
          </Text>
        </View>
      </View>
    </Marker>
  );
}

const HALO = 58;
const LABEL_H = 20;
const PLAN_ANCHOR_Y = HALO / 2 / (HALO + 2 + LABEL_H); // the pin's centre sits on the turf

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
  userHalo: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "rgba(59,130,246,0.25)",
    alignItems: "center",
    justifyContent: "center",
  },
  userDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#3B82F6",
    borderWidth: 3,
    borderColor: "#FFFFFF",
  },
  planWrap: {
    alignItems: "center",
    width: 96,
  },
  planHalo: {
    width: HALO,
    height: HALO,
    borderRadius: HALO / 2,
    backgroundColor: "rgba(198,255,0,0.18)",
    borderColor: "rgba(198,255,0,0.45)",
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  planHaloSelected: {
    backgroundColor: "rgba(198,255,0,0.32)",
    borderColor: colors.accent,
  },
  planPin: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
  },
  planPinBooking: {
    backgroundColor: colors.accent,
    borderColor: colors.background,
  },
  planPinTournament: {
    backgroundColor: colors.background,
    borderColor: colors.accent,
  },
  planBadge: {
    position: "absolute",
    top: 4,
    right: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.background,
    borderColor: colors.accent,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  planBadgeTournament: {
    backgroundColor: colors.accent,
    borderColor: colors.background,
  },
  planLabel: {
    marginTop: 2,
    height: LABEL_H,
    paddingHorizontal: 8,
    borderRadius: LABEL_H / 2,
    backgroundColor: colors.accent,
    justifyContent: "center",
  },
  planLabelTournament: {
    backgroundColor: colors.background,
    borderColor: colors.accent,
    borderWidth: 1,
  },
  planLabelText: {
    color: colors.onAccent,
    fontSize: 11,
    fontWeight: "800",
  },
  planLabelTextTournament: {
    color: colors.accent,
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
