// Challenge rules. Changing any of these needs a redeploy.
export const CHALLENGE = {
  /** Day 1, as a calendar date in the challenge time zone. */
  start: process.env.NEXT_PUBLIC_CHALLENGE_START || "2027-01-01",
  days: 30,
  timeZone: "America/New_York",
  /** A day runs from this hour to the same hour the next day. 0 = midnight to midnight Eastern. */
  dayStartHour: 0,
  goalHours: 12,
} as const;

export const HOUR_MS = 3_600_000;
export const DAY_MS = 24 * HOUR_MS;
export const GOAL_MS = CHALLENGE.goalHours * HOUR_MS;
export const TOTAL_GOAL_MS = CHALLENGE.goalHours * CHALLENGE.days * HOUR_MS;
