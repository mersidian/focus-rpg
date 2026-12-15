/**
 * What the iPhone widget shows, worked out from rows already read.
 *
 * Pure, like the engines it leans on: no database and no clock of its own. The
 * widget is a reader and nothing else — it never settles a session, never walks
 * the streak into the ledger, never creates a row. A session the timer has
 * finished but nobody has asked about yet is still `active` in the table, so
 * this asks `evaluate` what it has become and reports it as waiting for its
 * report, which is exactly what the next real request will make it.
 *
 * The streak is walked the same way: in memory, from the last judged day to
 * yesterday, with the ledger's verdicts honoured. That is what the next page
 * load will write, and the widget shows it without writing it.
 */

import { addDays, dayRange, daysBetween, weekdayOf, gameDay } from "./game-day";
import { describeLevel, rankProgress } from "./levels";
import { evaluate, type EngineSession } from "./session-engine";
import {
  walkDays,
  type DayActivity,
  type DayState,
  type StreakState,
} from "./streak-engine";

export type WidgetInput = {
  now: number;
  timezone: string;
  restWeekdays: readonly number[];
  streak: StreakState;
  judged: ReadonlyMap<string, DayState>;
  vacationDays: ReadonlySet<string>;
  /** Completed and awaiting-report sessions per game day, with focused ms. */
  activity: ReadonlyMap<string, DayActivity & { focusedMs: number }>;
  xp: number;
  level: number;
  live: EngineSession | null;
  awaiting: { plannedMinutes: number; startedAt: number; endedAt: number | null } | null;
};

export type WidgetView = {
  at: number;
  today: { day: string; minutes: number; sessions: number };
  /** The last seven game days, oldest first, today last. */
  week: { day: string; label: string; minutes: number }[];
  streak: { days: number; workedToday: boolean; freezes: number; restToday: boolean };
  level: {
    level: number;
    title: string;
    xp: number;
    nextXp: number | null;
    toNext: number | null;
    progress: number;
  };
  session:
    | { state: "running"; minutes: number; startedAt: number; endsAt: number }
    | { state: "paused"; minutes: number; startedAt: number; resumesBy: number }
    | { state: "report"; minutes: number; startedAt: number; endedAt: number }
    | null;
};

const WEEKDAY_SHORT = ["S", "M", "T", "W", "T", "F", "S"];

export function widgetView(input: WidgetInput): WidgetView {
  const { now, timezone } = input;
  const today = gameDay(now, timezone);

  // A finished-but-unasked session counts toward its day, as reconcile will make it.
  const activity = new Map(input.activity);
  const verdict = input.live ? evaluate(input.live, now) : null;
  if (input.live && verdict?.kind === "complete") {
    const day = gameDay(input.live.startedAt, timezone);
    const prev = activity.get(day) ?? { completed: 0, abandoned: 0, focusedMs: 0 };
    activity.set(day, {
      ...prev,
      completed: prev.completed + 1,
      focusedMs: prev.focusedMs + input.live.plannedMinutes * 60_000,
    });
  }

  // Walk the elapsed days the server has not judged yet, without writing them.
  const yesterday = addDays(today, -1);
  const firstKnown = [...activity.keys()].sort()[0];
  const from = input.streak.lastEvaluatedDay
    ? addDays(input.streak.lastEvaluatedDay, 1)
    : (firstKnown ?? today);
  const days = daysBetween(from, yesterday) >= 0 ? dayRange(from, yesterday) : [];
  const { state } = walkDays({
    days,
    activity: (d) => activity.get(d),
    restWeekdays: input.restWeekdays,
    isVacation: (d) => input.vacationDays.has(d),
    state: input.streak,
    judged: (d) => input.judged.get(d),
  });

  const todayActivity = activity.get(today);
  const workedToday = (todayActivity?.completed ?? 0) > 0;
  // Today's session credits the run the moment it is logged; show it the same way.
  const streakDays =
    workedToday && state.lastCountedDay !== today ? state.streak + 1 : state.streak;

  const week = dayRange(addDays(today, -6), today).map((day) => ({
    day,
    label: WEEKDAY_SHORT[weekdayOf(day)],
    minutes: Math.round((activity.get(day)?.focusedMs ?? 0) / 60_000),
  }));

  const info = describeLevel(input.level);

  let session: WidgetView["session"] = null;
  if (input.live && verdict) {
    const base = { minutes: input.live.plannedMinutes, startedAt: input.live.startedAt };
    if (verdict.kind === "running") {
      session = { state: "running", ...base, endsAt: verdict.completeAt };
    } else if (verdict.kind === "paused") {
      session = { state: "paused", ...base, resumesBy: verdict.pauseExhaustAt };
    } else if (verdict.kind === "complete") {
      session = { state: "report", ...base, endedAt: verdict.at };
    }
  }
  if (!session && input.awaiting) {
    session = {
      state: "report",
      minutes: input.awaiting.plannedMinutes,
      startedAt: input.awaiting.startedAt,
      endedAt:
        input.awaiting.endedAt ??
        input.awaiting.startedAt + input.awaiting.plannedMinutes * 60_000,
    };
  }

  return {
    at: now,
    today: {
      day: today,
      minutes: Math.round((todayActivity?.focusedMs ?? 0) / 60_000),
      sessions: todayActivity?.completed ?? 0,
    },
    week,
    streak: {
      days: streakDays,
      workedToday,
      freezes: state.freezes,
      restToday: input.restWeekdays.includes(weekdayOf(today)),
    },
    level: {
      level: info.level,
      title: info.fullTitle,
      xp: input.xp,
      nextXp: info.nextXp,
      toNext: info.nextXp === null ? null : Math.max(0, info.nextXp - input.xp),
      progress: rankProgress(input.xp, info.level),
    },
    session,
  };
}
