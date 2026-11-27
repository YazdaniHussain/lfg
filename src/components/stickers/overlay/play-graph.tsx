import { G, Rect } from "react-native-svg";

import { ShadowText } from "@/components/stickers/shadow-text";

export type PlayDay = { key: string; games: number; isToday: boolean };

type Props = {
  weeks: PlayDay[][]; // 12 weeks (oldest first), each Monday..Sunday
  streakWeeks: number; // the last N weeks that make up the current streak
  x: number;
  y: number;
};

const LIME = "#C6FF00";
const CELL = 54;
const GAP = 10;
const DAY_LABELS = ["M", "", "W", "", "F", "", "S"];

// Your season like a contribution graph: one square per day for the last 12
// weeks, brighter the more you played, with the current streak outlined.
export function PlayGraph({ weeks, streakWeeks, x, y }: Props) {
  const left = x + 50;
  const streakStart = weeks.length - streakWeeks;
  // If you haven't played yet this week, the streak ends with LAST week.
  const playedThisWeek = weeks[weeks.length - 1]?.some((d) => d.games > 0);
  const streakFirst = playedThisWeek ? streakStart : streakStart - 1;
  const streakLast = playedThisWeek ? weeks.length - 1 : weeks.length - 2;

  return (
    <G>
      {DAY_LABELS.map((label, row) =>
        label ? (
          <ShadowText key={row} x={x} y={y + row * (CELL + GAP) + CELL * 0.7} size={26} weight="700" fill="#FFFFFF">
            {label}
          </ShadowText>
        ) : null
      )}

      {/* The current streak: a lime outline around those weeks. */}
      {streakWeeks > 0 && streakFirst >= 0 ? (
        <Rect
          x={left + streakFirst * (CELL + GAP) - 8}
          y={y - 8}
          width={(streakLast - streakFirst + 1) * (CELL + GAP) - GAP + 16}
          height={7 * (CELL + GAP) - GAP + 16}
          rx={16}
          fill="none"
          stroke={LIME}
          strokeWidth={5}
        />
      ) : null}

      {weeks.map((week, col) =>
        week.map((day, row) => (
          <Rect
            key={day.key}
            x={left + col * (CELL + GAP)}
            y={y + row * (CELL + GAP)}
            width={CELL}
            height={CELL}
            rx={12}
            fill={day.games > 0 ? LIME : "#FFFFFF"}
            fillOpacity={day.games >= 2 ? 1 : day.games === 1 ? 0.6 : 0.14}
            stroke={day.isToday ? "#FFFFFF" : "none"}
            strokeWidth={day.isToday ? 4 : 0}
          />
        ))
      )}
    </G>
  );
}
