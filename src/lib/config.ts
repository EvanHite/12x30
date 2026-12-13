export const TIME_ZONE = "America/New_York";
export const HOUR_MS = 3_600_000;
export const DAY_MS = 24 * HOUR_MS;

export interface Goals {
  goalMinutes: number;
  days: number;
  freezes: number;
}

export interface Rules extends Goals {
  start: string;
}

export const DEFAULTS: Goals = { goalMinutes: 720, days: 30, freezes: 3 };
export const MAX_DAYS = 365;
export const goalMs = (rules: Goals) => rules.goalMinutes * 60_000;

export function validGoals({ goalMinutes, days, freezes }: Record<keyof Goals, unknown>): boolean {
  return typeof goalMinutes === "number" && Number.isInteger(goalMinutes) && goalMinutes > 0 && goalMinutes <= 1440 && goalMinutes % 15 === 0 &&
    typeof days === "number" && Number.isInteger(days) && days >= 1 && days <= MAX_DAYS &&
    typeof freezes === "number" && Number.isInteger(freezes) && freezes >= 0 && freezes <= days;
}
