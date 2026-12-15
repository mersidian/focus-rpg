import "server-only";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "./db";
import {
  accounts,
  dayLedger,
  focusSessions,
  gameState,
  streakState,
  userSettings,
  vacations,
} from "./db/schema";
import { dayRange, DEFAULT_TIMEZONE } from "./game-day";
import { emptyState, type DayState } from "./streak-engine";
import { loadActivity } from "./streak-service";
import { widgetView, type WidgetView } from "./widget-view";

/**
 * Reads, and only reads, what the iPhone widget shows.
 *
 * The widget cannot sign in and holds no secret, so this answers without a
 * session, for the one character the deployment has: the user with a GitHub
 * account (ALLOWED_GITHUB_LOGIN keeps that to one). It therefore returns only
 * the handful of numbers the widget draws — no project names, notes or log —
 * and writes nothing: no `reconcile`, no streak walk into the ledger, none of
 * the load-or-create helpers that insert a row when one is missing.
 *
 * One wave of reads. The activity query buckets by the user's time zone, so it
 * runs with the default beside the rest and again only if the setting differs.
 */
export async function loadWidgetView(now = Date.now()): Promise<WidgetView | null> {
  const [owner] = await db
    .select({ userId: accounts.userId })
    .from(accounts)
    .where(eq(accounts.provider, "github"))
    .limit(1);
  if (!owner) return null;
  const userId = owner.userId;

  const [
    [settings],
    [streakRow],
    [state],
    [live],
    [awaiting],
    vacationRows,
    judgedRows,
    defaultActivity,
  ] = await Promise.all([
    db.select().from(userSettings).where(eq(userSettings.userId, userId)),
    db.select().from(streakState).where(eq(streakState.userId, userId)),
    db.select().from(gameState).where(eq(gameState.userId, userId)),
    db
      .select()
      .from(focusSessions)
      .where(
        and(
          eq(focusSessions.userId, userId),
          inArray(focusSessions.status, ["active", "paused"]),
        ),
      )
      .orderBy(desc(focusSessions.startedAt))
      .limit(1),
    db
      .select()
      .from(focusSessions)
      .where(
        and(
          eq(focusSessions.userId, userId),
          eq(focusSessions.status, "awaiting_report"),
        ),
      )
      .orderBy(desc(focusSessions.startedAt))
      .limit(1),
    db
      .select()
      .from(vacations)
      .where(and(eq(vacations.userId, userId), isNull(vacations.cancelledAt))),
    db
      .select({ day: dayLedger.day, state: dayLedger.state })
      .from(dayLedger)
      .where(eq(dayLedger.userId, userId)),
    loadActivity(userId, DEFAULT_TIMEZONE),
  ]);

  const timezone = settings?.timezone ?? DEFAULT_TIMEZONE;
  const activity =
    timezone === DEFAULT_TIMEZONE ? defaultActivity : await loadActivity(userId, timezone);

  const vacationDays = new Set<string>();
  for (const v of vacationRows) for (const d of dayRange(v.startDay, v.endDay)) vacationDays.add(d);

  return widgetView({
    now,
    timezone,
    restWeekdays: settings?.restWeekdays ?? [],
    streak: streakRow
      ? {
          streak: streakRow.streak,
          longestStreak: streakRow.longestStreak,
          freezes: streakRow.freezes,
          pendingFreezes: streakRow.pendingFreezes,
          meter: streakRow.meter,
          streakFreezesGranted: streakRow.streakFreezesGranted,
          lastCountedDay: streakRow.lastCountedDay,
          lastEvaluatedDay: streakRow.lastEvaluatedDay,
        }
      : emptyState(),
    judged: new Map(judgedRows.map((r) => [r.day, r.state as DayState])),
    vacationDays,
    activity,
    xp: state?.xp ?? 0,
    level: state?.level ?? 1,
    live: live
      ? {
          plannedMinutes: live.plannedMinutes,
          ruleset: live.ruleset,
          status: live.status,
          startedAt: live.startedAt.getTime(),
          pausedAt: live.pausedAt?.getTime() ?? null,
          pausedMs: live.pausedMs,
          pauseCount: live.pauseCount,
        }
      : null,
    awaiting: awaiting
      ? {
          plannedMinutes: awaiting.plannedMinutes,
          startedAt: awaiting.startedAt.getTime(),
          endedAt: awaiting.endedAt?.getTime() ?? null,
        }
      : null,
  });
}
