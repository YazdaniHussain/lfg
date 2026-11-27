// All times in the app are shown in IST. India has no daylight saving, so IST
// is always UTC + 5:30. We shift by that offset ourselves instead of relying on
// the phone's time zone, so a phone set to another zone still shows IST.

const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// A Date whose UTC fields (getUTCHours etc.) read as the IST wall-clock time.
function toIstWallClock(date: Date): Date {
  return new Date(date.getTime() + IST_OFFSET_MS);
}

export type DayOption = {
  key: string; // e.g. "2026-11-27", unique per chip
  label: string; // "Today", "Tomorrow", "Sat"
  dateText: string; // "27 Nov"
  startIso: string; // IST midnight as a UTC timestamp, for the database query
  endIso: string; // next IST midnight
};

// `count` IST calendar days starting `startOffset` days from today
// (0 = today; -3 = three days ago, used by the owner to look back).
export function nextDays(count: number, startOffset = 0): DayOption[] {
  const nowIst = toIstWallClock(new Date());
  const year = nowIst.getUTCFullYear();
  const month = nowIst.getUTCMonth();
  const day = nowIst.getUTCDate();

  const days: DayOption[] = [];
  for (let i = 0; i < count; i++) {
    const offset = startOffset + i;
    // Date.UTC rolls over correctly (e.g. 31 Dec + 1 -> 1 Jan).
    const wallMidnight = Date.UTC(year, month, day + offset);
    const wall = new Date(wallMidnight);
    const start = new Date(wallMidnight - IST_OFFSET_MS);
    const end = new Date(wallMidnight + 24 * 60 * 60 * 1000 - IST_OFFSET_MS);

    days.push({
      key: wall.toISOString().slice(0, 10),
      label:
        offset === 0 ? "Today" : offset === 1 ? "Tomorrow" : offset === -1 ? "Yesterday" : WEEKDAYS[wall.getUTCDay()],
      dateText: `${wall.getUTCDate()} ${MONTHS[wall.getUTCMonth()]}`,
      startIso: start.toISOString(),
      endIso: end.toISOString(),
    });
  }
  return days;
}

function hourParts(iso: string) {
  const ist = toIstWallClock(new Date(iso));
  const hours24 = ist.getUTCHours();
  const minutes = String(ist.getUTCMinutes()).padStart(2, "0");
  const period = hours24 < 12 ? "AM" : "PM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return { text: `${hours12}:${minutes}`, period };
}

// "6:00 - 7:00 PM", or "11:00 AM - 12:00 PM" when AM/PM differs.
export function formatTimeRange(startIso: string, endIso: string): string {
  const start = hourParts(startIso);
  const end = hourParts(endIso);
  if (start.period === end.period) {
    return `${start.text} - ${end.text} ${end.period}`;
  }
  return `${start.text} ${start.period} - ${end.text} ${end.period}`;
}

// "7:00 PM" (IST).
export function formatClock(iso: string): string {
  const { text, period } = hourParts(iso);
  return `${text} ${period}`;
}

// "Sat 7 PM" or "Sat 7:30 PM" (IST), for short messages like WhatsApp shares.
export function formatShortStart(iso: string): string {
  const ist = toIstWallClock(new Date(iso));
  const { text, period } = hourParts(iso);
  const time = text.endsWith(":00") ? text.slice(0, -3) : text;
  return `${WEEKDAYS[ist.getUTCDay()]} ${time} ${period}`;
}

// "Sat, 28 Nov" (IST calendar day of the given time).
export function formatDay(iso: string): string {
  const ist = toIstWallClock(new Date(iso));
  return `${WEEKDAYS[ist.getUTCDay()]}, ${ist.getUTCDate()} ${MONTHS[ist.getUTCMonth()]}`;
}
