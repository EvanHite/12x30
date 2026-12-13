// The two people in the challenge. Order sets their color slot (p1, p2).
export const PEOPLE = [
  { id: "alex", name: "Alex" },
  { id: "sam", name: "Sam" },
] as const;

export function slotOf(userId: string): 1 | 2 {
  return PEOPLE.findIndex((p) => p.id === userId) === 1 ? 2 : 1;
}
