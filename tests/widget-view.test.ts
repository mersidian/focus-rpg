import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyState } from "../src/lib/streak-engine.ts";
import { widgetView, type WidgetInput } from "../src/lib/widget-view.ts";

const TZ = "Asia/Bangkok";
// 2026-12-15 10:00 in Bangkok, game day 2026-12-15 (a Tuesday).
const NOW = Date.UTC(2026, 11, 15, 3, 0);

function input(over: Partial<WidgetInput> = {}): WidgetInput {
  return {
    now: NOW,
    timezone: TZ,
    restWeekdays: [0, 6],
    streak: { ...emptyState(), streak: 4, longestStreak: 4, lastCountedDay: "2026-12-14", lastEvaluatedDay: "2026-12-14" },
    judged: new Map(),
    vacationDays: new Set(),
    activity: new Map([["2026-12-14", { completed: 2, abandoned: 0, focusedMs: 50 * 60_000 }]]),
    xp: 0,
    level: 1,
    live: null,
    awaiting: null,
    ...over,
  };
}

test("a quiet morning after a worked day: the streak stands and today is empty", () => {
  const v = widgetView(input());
  assert.equal(v.today.day, "2026-12-15");
  assert.equal(v.today.minutes, 0);
  assert.equal(v.streak.days, 4);
  assert.equal(v.streak.workedToday, false);
  assert.equal(v.week.length, 7);
  assert.equal(v.week.at(-1)?.day, "2026-12-15");
  assert.equal(v.week.at(-2)?.minutes, 50);
  assert.equal(v.session, null);
});

test("a session logged today counts toward the streak before the walk writes it", () => {
  const activity = new Map(input().activity);
  activity.set("2026-12-15", { completed: 1, abandoned: 0, focusedMs: 25 * 60_000 });
  const v = widgetView(input({ activity }));
  assert.equal(v.today.minutes, 25);
  assert.equal(v.streak.days, 5);
  assert.equal(v.streak.workedToday, true);
});

test("an unjudged empty day with no freeze breaks the run, as the next request will", () => {
  const v = widgetView(
    input({ streak: { ...input().streak, lastCountedDay: "2026-12-13", lastEvaluatedDay: "2026-12-13" }, activity: new Map() }),
  );
  assert.equal(v.streak.days, 0);
});

test("a finished session nobody has asked about reads as waiting for its report, and counts today", () => {
  const startedAt = NOW - 30 * 60_000;
  const v = widgetView(
    input({
      live: { plannedMinutes: 25, ruleset: "mobile", status: "active", startedAt, pausedAt: null, pausedMs: 0, pauseCount: 0 },
    }),
  );
  assert.equal(v.session?.state, "report");
  assert.equal(v.today.minutes, 25);
});

test("a running session says when it ends", () => {
  const startedAt = NOW - 10 * 60_000;
  const v = widgetView(
    input({
      live: { plannedMinutes: 25, ruleset: "mobile", status: "active", startedAt, pausedAt: null, pausedMs: 0, pauseCount: 0 },
    }),
  );
  assert.deepEqual(v.session, { state: "running", minutes: 25, startedAt, endsAt: startedAt + 25 * 60_000 });
});

test("level progress reads the ladder and never goes below zero after a fall in XP", () => {
  const v = widgetView(input({ xp: 0, level: 3 }));
  assert.equal(v.level.level, 3);
  assert.equal(v.level.progress, 0);
  assert.ok(v.level.title.length > 0);
});
