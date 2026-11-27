import "leaflet/dist/leaflet.css";

import L from "leaflet";
import { useEffect } from "react";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";

import { ZOOM, type LatLng, type TurfMapProps } from "@/components/map/types";
import { colors } from "@/constants/theme";

// Browser version. react-native-maps only works on phones, so on web Expo
// loads THIS file instead (same name + ".web"). Leaflet draws the map using
// free OpenStreetMap data (dark tiles from CARTO, which are built on it).

// Our own round markers drawn with HTML, so we don't need Leaflet's image files.
function dotIcon(size: number, color: string, border: string) {
  return L.divIcon({
    className: "", // no default Leaflet styling
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:50%;background:${color};border:3px solid ${border};box-sizing:border-box;transition:transform 0.2s;"></div>`,
  });
}
const PIN = dotIcon(18, colors.accent, colors.background);
const PIN_SELECTED = dotIcon(28, colors.accent, colors.background);
const USER = dotIcon(16, "#3B82F6", "#FFFFFF");
const DRAG_PIN = dotIcon(30, colors.accent, "#FFFFFF");

// MapContainer only reads `center` once; this moves the map when it changes.
function Recenter({ center, zoom }: { center: LatLng; zoom: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([center.lat, center.lng], zoom);
  }, [map, center.lat, center.lng, zoom]);
  return null;
}

function EmptyMapClicks({ onPress }: { onPress?: () => void }) {
  useMapEvents({ click: () => onPress?.() });
  return null;
}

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
  const level = ZOOM[zoom].level;

  return (
    <MapContainer
      center={[center.lat, center.lng]}
      zoom={level}
      style={{ position: "absolute", inset: 0, background: colors.background }}
      zoomControl={false}
      attributionControl
      dragging={interactive}
      scrollWheelZoom={interactive}
      doubleClickZoom={interactive}
      touchZoom={interactive}
    >
      <TileLayer
        url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
      />
      <Recenter center={center} zoom={level} />
      <EmptyMapClicks onPress={onMapPress} />

      {markers.map((marker) => (
        <Marker
          key={marker.id}
          position={[marker.lat, marker.lng]}
          icon={marker.id === selectedId ? PIN_SELECTED : PIN}
          title={marker.title}
          eventHandlers={{
            click: (e) => {
              L.DomEvent.stopPropagation(e); // don't also count as a map click
              onMarkerPress?.(marker.id);
            },
          }}
        />
      ))}

      {userLocation ? (
        <Marker position={[userLocation.lat, userLocation.lng]} icon={USER} interactive={false} />
      ) : null}

      {draggablePin ? (
        <Marker
          position={[draggablePin.lat, draggablePin.lng]}
          icon={DRAG_PIN}
          draggable
          eventHandlers={{
            dragend: (e) => {
              const { lat, lng } = (e.target as L.Marker).getLatLng();
              onPinMove?.({ lat, lng });
            },
          }}
        />
      ) : null}
    </MapContainer>
  );
}
