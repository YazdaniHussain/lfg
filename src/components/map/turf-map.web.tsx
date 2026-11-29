import "leaflet/dist/leaflet.css";

import L from "leaflet";
import { useFonts } from "expo-font";
import { useEffect } from "react";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";

import { MaterialCommunityIcons } from "@expo/vector-icons";

import { ZOOM, type LatLng, type MarkerHighlight, type TurfMapProps } from "@/components/map/types";
import { colors, isLightTheme } from "@/constants/theme";

// Browser version. react-native-maps only works on phones, so on web Expo
// loads THIS file instead (same name + ".web"). Leaflet draws the map using
// free OpenStreetMap tiles (no key), turned dark with a CSS filter.
// (CARTO's dark tiles used to be free but now need an API key.)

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
const USER = L.divIcon({
  className: "",
  iconSize: [30, 30],
  iconAnchor: [15, 15],
  html: `<div style="width:30px;height:30px;border-radius:50%;background:rgba(59,130,246,0.25);display:flex;align-items:center;justify-content:center;"><div style="width:16px;height:16px;border-radius:50%;background:#3B82F6;border:3px solid #FFFFFF;box-sizing:border-box;"></div></div>`,
});
const DRAG_PIN = dotIcon(30, colors.accent, "#FFFFFF");

// An icon from the MaterialCommunityIcons font (already loaded by the app's
// other icons), as one HTML character.
function glyph(name: string, size: number, color: string) {
  const code = (MaterialCommunityIcons.glyphMap as Record<string, number>)[name] ?? 0;
  return `<span style="font-family:material-community;font-size:${size}px;line-height:1;color:${color};">&#${code};</span>`;
}

// A turf you're going to: big pin with the sport icon, a badge (ticket for a
// booking, trophy for a tournament) and when ("Sat 6 PM") underneath.
// Same look as the phone version (turf-map.tsx), with a soft pulse.
const HALO = 58;
function planIcon(h: MarkerHighlight, selected: boolean) {
  const tournament = h.kind === "tournament";
  const lime = colors.accent;
  const dark = colors.background;
  const pin = tournament ? `background:${dark};border:3px solid ${lime};` : `background:${lime};border:3px solid ${dark};`;
  const badge = tournament ? `background:${lime};border:1.5px solid ${dark};` : `background:${dark};border:1.5px solid ${lime};`;
  const label = tournament ? `background:${dark};color:${lime};border:1px solid ${lime};` : `background:${lime};color:${dark};`;
  const halo = selected ? "rgba(198,255,0,0.32)" : "rgba(198,255,0,0.18)";
  const ring = selected ? lime : "rgba(198,255,0,0.45)";
  return L.divIcon({
    className: "",
    iconSize: [96, HALO + 22],
    iconAnchor: [48, HALO / 2], // the pin's centre sits on the turf
    html: `
      <div style="width:96px;display:flex;flex-direction:column;align-items:center;font-family:sans-serif;">
        <div style="position:relative;width:${HALO}px;height:${HALO}px;border-radius:50%;background:${halo};border:1px solid ${ring};box-sizing:border-box;display:flex;align-items:center;justify-content:center;">
          <div style="position:absolute;inset:-1px;border-radius:50%;border:2px solid ${lime};animation:lfgPulse 1.8s ease-out infinite;"></div>
          <div style="width:40px;height:40px;border-radius:50%;${pin}box-sizing:border-box;display:flex;align-items:center;justify-content:center;">
            ${glyph(h.icon, 22, tournament ? lime : dark)}
          </div>
          <div style="position:absolute;top:4px;right:4px;width:20px;height:20px;border-radius:50%;${badge}box-sizing:border-box;display:flex;align-items:center;justify-content:center;">
            ${glyph(tournament ? "trophy" : "ticket-confirmation", 11, tournament ? dark : lime)}
          </div>
        </div>
        <div style="margin-top:2px;height:20px;padding:0 8px;border-radius:10px;${label}box-sizing:border-box;display:flex;align-items:center;font-size:11px;font-weight:800;white-space:nowrap;">${h.label}</div>
      </div>`,
  });
}

// Page CSS (added once): the pulse for highlighted pins, and the dark map:
// light OpenStreetMap tiles inverted, with colours turned back the right way.
function useMapStyles() {
  useEffect(() => {
    if (document.getElementById("lfg-map-css")) return;
    const style = document.createElement("style");
    style.id = "lfg-map-css";
    style.textContent =
      "@keyframes lfgPulse{0%{transform:scale(0.8);opacity:0.9}100%{transform:scale(1.45);opacity:0}}" +
      ".lfg-dark-tiles{filter:invert(1) hue-rotate(180deg) brightness(0.85) contrast(0.9) saturate(0.4);}";
    document.head.appendChild(style);
  }, []);
}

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
  useMapStyles();
  useFonts(MaterialCommunityIcons.font); // the sport icons inside highlighted pins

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
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        className={isLightTheme ? undefined : "lfg-dark-tiles"}
        maxZoom={19}
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      />
      <Recenter center={center} zoom={level} />
      <EmptyMapClicks onPress={onMapPress} />

      {markers.map((marker) => (
        <Marker
          key={marker.id}
          position={[marker.lat, marker.lng]}
          icon={
            marker.highlight
              ? planIcon(marker.highlight, marker.id === selectedId)
              : marker.id === selectedId
                ? PIN_SELECTED
                : PIN
          }
          zIndexOffset={marker.highlight ? 800 : 0} // above ordinary turf dots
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
        <Marker position={[userLocation.lat, userLocation.lng]} icon={USER} interactive={false} zIndexOffset={1000} />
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
