import type { Sport } from "@/lib/turfs";

// Every sport the app supports, in the order they're shown.
// Must match public.allowed_sports() in 022_more_sports.sql.
export const SPORTS: Sport[] = [
  "cricket",
  "football",
  "badminton",
  "tennis",
  "pickleball",
  "basketball",
  "volleyball",
  "hockey",
  "kabaddi",
];

// MaterialCommunityIcons names for each sport.
export const SPORT_ICONS = {
  cricket: "cricket",
  football: "soccer",
  badminton: "badminton",
  tennis: "tennis",
  pickleball: "table-tennis", // a paddle: the closest icon there is
  basketball: "basketball",
  volleyball: "volleyball",
  hockey: "hockey-sticks",
  kabaddi: "kabaddi",
} as const satisfies Record<Sport, string>;

export const SPORT_LABELS: Record<Sport, string> = {
  cricket: "Cricket",
  football: "Football",
  badminton: "Badminton",
  tennis: "Tennis",
  pickleball: "Pickleball",
  basketball: "Basketball",
  volleyball: "Volleyball",
  hockey: "Hockey",
  kabaddi: "Kabaddi",
};
