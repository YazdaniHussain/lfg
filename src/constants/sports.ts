import type { Sport } from "@/lib/turfs";

// MaterialCommunityIcons names for each sport.
export const SPORT_ICONS = { cricket: "cricket", football: "soccer" } as const satisfies Record<
  Sport,
  string
>;

export const SPORT_LABELS: Record<Sport, string> = {
  cricket: "Cricket",
  football: "Football",
};
