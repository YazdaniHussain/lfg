// Chance of rain per hour at a turf, from Open-Meteo (free, no key). Only the
// TURF's location is sent, never the player's. Shown for outdoor turfs: on
// the turf page's hours, the game pass and My games.

import { useEffect, useState } from "react";

type RainByHour = Map<string, number>; // "2026-12-05T18" (India time) -> 0-100 %
const cache = new Map<string, { at: number; data: RainByHour }>();
const FRESH_MS = 30 * 60 * 1000; // a forecast is good for half an hour

const IST_MS = 5.5 * 60 * 60 * 1000;
// "2026-12-05T12:30:00Z" -> "2026-12-05T18" (the India-time hour it falls in)
const istHour = (iso: string) => new Date(new Date(iso).getTime() + IST_MS).toISOString().slice(0, 13);

export async function fetchRain(lat: number, lng: number): Promise<RainByHour> {
  const key = `${lat.toFixed(2)},${lng.toFixed(2)}`; // turfs ~1 km apart share one forecast
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < FRESH_MS) return hit.data;
  const url =
    "https://api.open-meteo.com/v1/forecast" +
    `?latitude=${lat.toFixed(3)}&longitude=${lng.toFixed(3)}` +
    "&hourly=precipitation_probability&timezone=Asia%2FKolkata&forecast_days=16";
  const res = await fetch(url);
  if (!res.ok) throw new Error("Weather isn't available right now.");
  const json = (await res.json()) as { hourly?: { time: string[]; precipitation_probability: (number | null)[] } };
  const data: RainByHour = new Map();
  json.hourly?.time.forEach((t, i) => {
    const p = json.hourly!.precipitation_probability[i];
    if (typeof p === "number") data.set(t.slice(0, 13), p);
  });
  cache.set(key, { at: Date.now(), data });
  return data;
}

// The forecast for a turf (null while loading, for indoor turfs, or if it fails).
export function useRain(place: { lat: number; lng: number; is_outdoor: boolean } | null | undefined): RainByHour | null {
  const [data, setData] = useState<RainByHour | null>(null);
  const lat = place?.is_outdoor ? place.lat : null;
  const lng = place?.is_outdoor ? place.lng : null;
  useEffect(() => {
    if (lat === null || lng === null) return;
    let alive = true;
    fetchRain(lat, lng)
      .then((d) => alive && setData(d))
      .catch(() => undefined); // no forecast: simply nothing shown
    return () => {
      alive = false;
    };
  }, [lat, lng]);
  return lat === null ? null : data;
}

// Chance of rain in the hour a game starts (null = no forecast that far ahead).
export function rainAt(rain: RainByHour | null, startsAt: string): number | null {
  return rain?.get(istHour(startsAt)) ?? null;
}

// Worth showing? (Below 30% it's just noise.)
export const showRain = (p: number | null): p is number => p !== null && p >= 30;
