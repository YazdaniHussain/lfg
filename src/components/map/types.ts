// Props shared by turf-map.tsx (phones) and turf-map.web.tsx (browser), so
// screens use <TurfMap /> the same way everywhere.

export type LatLng = { lat: number; lng: number };

// A turf you're going to: drawn as a big highlighted pin with the sport's icon.
// booking = filled lime pin + ticket badge; tournament = outlined pin + trophy badge.
export type MarkerHighlight = {
  kind: "booking" | "tournament";
  icon: string; // MaterialCommunityIcons name of the sport
  label: string; // "Sat 6 PM"
};

export type MapMarker = LatLng & {
  id: string;
  title: string;
  highlight?: MarkerHighlight | null;
};

export type TurfMapProps = {
  center: LatLng; // where the map opens
  zoom?: "area" | "close"; // area = whole town, close = one turf
  markers: MapMarker[];
  selectedId?: string | null; // drawn bigger
  userLocation?: LatLng | null; // a blue dot
  onMarkerPress?: (id: string) => void;
  onMapPress?: () => void; // tap on empty map (e.g. to close a card)
  // Step 8 (owner listing): a pin you can drag to the turf's exact spot.
  draggablePin?: LatLng | null;
  onPinMove?: (position: LatLng) => void;
  interactive?: boolean; // false = fixed preview (no pan/zoom)
};

// How much of the map to show, in degrees of latitude (phones) / zoom level (web).
export const ZOOM = {
  area: { delta: 0.12, level: 12 },
  close: { delta: 0.008, level: 16 },
} as const;
