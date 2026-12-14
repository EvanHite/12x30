import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SeasonGrid } from "../src/components/season-grid";
import { DEFAULTS, goalMs } from "../src/lib/config";
import { dayKeyOf, endOfDay, lastDay, summarize, startOfDay, type WorkSession } from "../src/lib/stats";

const FIRST_DAY = "2027-01-01";
const rules = { ...DEFAULTS, start: FIRST_DAY, freezes: 0 };
const GOAL_MS = goalMs(rules);
const LAST_DAY = lastDay(rules);
const PEOPLE = ["Alex", "Sam"].map((name, i) => ({ id: name, name, color: i+1, leftAt: null }));
const start = startOfDay(FIRST_DAY);
const session: WorkSession = {
  id: 1, userId: PEOPLE[0].id, start, end: null, source: "clock", edited: false, note: null,
};

function grid(now: number, sessions: WorkSession[], settings = rules) {
  const todayKey = dayKeyOf(now);
  return renderToStaticMarkup(createElement(SeasonGrid, {
    people: PEOPLE, rules: settings, todayKey, focus: todayKey, onPick: () => {},
    summaries: new Map(PEOPLE.map(p => [p.id, summarize(sessions,p.id,now,settings)])),
  }));
}

test("a running session earns its fire at the goal, with no early misses or future results", () => {
  assert.doesNotMatch(grid(start + GOAL_MS - 1, [session]), /🔥|💀/);
  const html = grid(start + GOAL_MS, [session]);
  assert.deepEqual(html.match(/🔥|💀/gu), ["🔥"]);
  assert.match(html, /aria-label="Day 1, [^"]*12h 00m, goal met/);
  assert.doesNotMatch(html, /goal missed/);
});

test("each person's row reserves a result slot even when today is undecided", () => {
  const html = grid(endOfDay(FIRST_DAY), [{ ...session, end: start + GOAL_MS }], { ...rules, days: 3 });
  const slots = [...html.matchAll(/<span class="sl-result" aria-hidden="true">([^<]*)<\/span>/gu)];
  assert.deepEqual(slots.map(([, result]) => result), ["🔥", "💀", "", "", "", ""]);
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

test("calendar shows a protected miss separately from a hit and an unprotected miss", () => {
  const html = grid(start + 48 * 3600000, [{ ...session, end: start + GOAL_MS }], { ...rules, days: 2, freezes: 1 });
  assert.deepEqual(html.match(/🔥|💀|❄️/gu), ["🔥", "💀", "❄️", "💀"]);
  assert.match(html, /Alex 0h 00m, streak frozen/);
});
