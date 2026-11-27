// The sky over Anantapur at a given moment: where the sun or moon is, the
// moon's phase and the time of day. Plain formulas, no internet needed.
// Good to a few minutes, which is plenty for a sticker.

const IST_OFFSET_H = 5.5;
const SOLAR_NOON_IST = 12.33; // Anantapur (77.6 E) is west of IST's 82.5 E line: noon ~12:20
const SYNODIC_MONTH_DAYS = 29.530588853; // new moon to new moon
const KNOWN_NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14); // 6 Jan 2000, 18:14 UTC

export type SkyPeriod = "night" | "dawn" | "day" | "dusk";

export type Sky = {
  hour: number; // IST, e.g. 19.5 = 7:30 PM
  sunrise: number; // IST hours
  sunset: number;
  period: SkyPeriod;
  sunT: number | null; // 0 = rising (left), 1 = setting (right); null at night
  moonT: number | null; // same, across the night; null by day
  moonPhase: number; // 0 = new, 0.5 = full, back to 1
  moonLit: number; // 0..1: how much of the moon is lit
};

export function skyAt(iso: string): Sky {
  const time = new Date(iso).getTime();
  const ist = new Date(time + IST_OFFSET_H * 3600 * 1000); // UTC fields = IST clock
  const hour = ist.getUTCHours() + ist.getUTCMinutes() / 60;

  // Day of year -> hours of daylight. At ~15 N it swings about +-1 hour
  // around 12 (longest near 21 June, shortest near 21 Dec).
  const startOfYear = Date.UTC(ist.getUTCFullYear(), 0, 1);
  const dayOfYear = Math.floor((ist.getTime() - startOfYear) / 86400000) + 1;
  // +0.17 h: the air bends sunlight, so the sun is visible a few minutes early/late.
  const daylight = 12.17 + 0.85 * Math.sin((2 * Math.PI * (dayOfYear - 80)) / 365);
  // "Equation of time": Earth's tilted, oval orbit shifts solar noon by up to
  // about +-16 minutes through the year.
  const b = (2 * Math.PI * (dayOfYear - 81)) / 365;
  const equationOfTimeMin = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
  const solarNoon = SOLAR_NOON_IST - equationOfTimeMin / 60;
  const sunrise = solarNoon - daylight / 2;
  const sunset = solarNoon + daylight / 2;

  const isDay = hour >= sunrise && hour <= sunset;
  const sunT = isDay ? (hour - sunrise) / daylight : null;
  const nightLength = 24 - daylight;
  const moonT = isDay ? null : ((hour - sunset + 24) % 24) / nightLength;

  let period: SkyPeriod = isDay ? "day" : "night";
  if (hour >= sunrise - 0.5 && hour <= sunrise + 1) period = "dawn";
  else if (hour >= sunset - 1 && hour <= sunset + 0.5) period = "dusk";

  const moonPhase = (((time - KNOWN_NEW_MOON_MS) / 86400000 / SYNODIC_MONTH_DAYS) % 1 + 1) % 1;
  const moonLit = (1 - Math.cos(2 * Math.PI * moonPhase)) / 2;

  return { hour, sunrise, sunset, period, sunT, moonT, moonPhase, moonLit };
}

// Sky colours (top of the dome, then the horizon) for each time of day.
export const SKY_COLOURS: Record<SkyPeriod, [string, string]> = {
  night: ["#05081A", "#16224A"],
  dawn: ["#2B1B4A", "#FF8A3D"],
  day: ["#1E7BE0", "#9ED8FF"],
  dusk: ["#3A1450", "#FF3D9A"],
};

export const PERIOD_LABEL: Record<SkyPeriod, string> = {
  night: "Night game",
  dawn: "Sunrise game",
  day: "Day game",
  dusk: "Sunset game",
};
