export const COLORS = ["Blue", "Orange", "Green", "Purple", "Pink", "Yellow"] as const;

export function validColor(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= COLORS.length;
}
