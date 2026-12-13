import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SeasonGrid } from "../src/components/season-grid";
import { GOAL_MS } from "../src/lib/config";
import { PEOPLE } from "../src/lib/people";
import { dayKeyOf, endOfDay, FIRST_DAY, LAST_DAY, startOfDay, type WorkSession } from "../src/lib/stats";

const start = startOfDay(FIRST_DAY);
const session: WorkSession = {
  id: 1, userId: PEOPLE[0].id, start, end: null, source: "clock", edited: false, note: null,
};

function grid(now: number, sessions: WorkSession[]) {
  const todayKey = dayKeyOf(now);
  return renderToStaticMarkup(createElement(SeasonGrid, {
    people: [...PEOPLE], sessions, now, todayKey, focus: todayKey, onPick: () => {},
  }));
}

test("a running session earns its fire at the goal, with no early misses or future results", () => {
  assert.doesNotMatch(grid(start + GOAL_MS - 1, [session]), /🔥|💀/);
  const html = grid(start + GOAL_MS, [session]);
  assert.deepEqual(html.match(/🔥|💀/gu), ["🔥"]);
  assert.match(html, /aria-label="Day 1, [^"]*12h 00m, goal met/);
  assert.doesNotMatch(html, /goal missed/);
});

test("each person gets their own result after midnight, including zero hours and corrections", () => {
  const midnight = endOfDay(FIRST_DAY);
  const finished = { ...session, end: start + GOAL_MS };
  const html = grid(midnight, [finished]);
  assert.deepEqual(html.match(/🔥|💀/gu), ["🔥", "💀"]);
  assert.match(html, /aria-label="Day 1, [^"]*goal met, [^"]*0h 00m, goal missed"/);
  const edited = { ...finished, edited: true, end: finished.end - 1 };
  assert.deepEqual(grid(midnight, [edited]).match(/🔥|💀/gu), ["💀", "💀"]);
});

test("only challenge days get results", () => {
  assert.doesNotMatch(grid(start - 1, []), /🔥|💀/);
  assert.equal(grid(endOfDay(LAST_DAY), []).match(/💀/gu)?.length, 60);
});
