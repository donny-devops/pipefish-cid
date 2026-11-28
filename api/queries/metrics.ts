import { and, desc, eq, gte, lt, sql, type SQL } from "drizzle-orm";
import { getDb } from "./connection";
import {
  anomalies,
  budgets,
  costRecords,
  recommendations,
  resources,
} from "@db/schema";
import type { CostFilter } from "@contracts/types";

function dayStr(d: Date) {
  return d.toISOString().slice(0, 10);
}

/**
 * Compute the current and previous comparison windows for a `days`-long
 * trailing range. `now` is injectable so the math is unit-testable.
 * End date is today (inclusive); the previous window is the `days` days
 * immediately before the current window.
 */
export function windowFor(days: number, now: Date = new Date()) {
  const end = new Date(now);
  end.setUTCHours(0, 0, 0, 0);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  const prevEnd = new Date(start); // exclusive
  const prevStart = new Date(prevEnd);
  prevStart.setUTCDate(prevStart.getUTCDate() - days);
  return {
    start: dayStr(start),
    end: dayStr(end),
    prevStart: dayStr(prevStart),
    prevEnd: dayStr(prevEnd),
  };
}

function whereFor(
  f: CostFilter,
  start: string,
  endExclusive?: string,
): SQL<unknown> {
  const conds: SQL<unknown>[] = [gte(costRecords.day, start)];
  if (endExclusive) conds.push(lt(costRecords.day, endExclusive));
  if (f.environment !== "all")
    conds.push(eq(costRecords.environment, f.environment));
  if (f.provider !== "all") conds.push(eq(costRecords.provider, f.provider));
  if (f.team !== "all") conds.push(eq(costRecords.team, f.team));
  return and(...conds)!;
}

const num = (v: unknown) => Number(v ?? 0);

/** Daily totals for the current window. */
export async function dailyTrend(f: CostFilter) {
  const db = getDb();
  const { start, prevStart, prevEnd } = windowFor(f.days);
  const rows = await db
    .select({
      day: costRecords.day,
      service: costRecords.service,
      total: sql<string>`sum(${costRecords.costUsd})`,
    })
    .from(costRecords)
    .where(whereFor(f, prevStart))
    .groupBy(costRecords.day, costRecords.service)
    .orderBy(costRecords.day);

  const current = new Map<string, Map<string, number>>();
  const prevDaily: number[] = [];
  const serviceTotals = new Map<string, number>();

  for (const r of rows) {
    const inCurrent = r.day >= start;
    if (!inCurrent) continue;
    if (!current.has(r.day)) current.set(r.day, new Map());
    current.get(r.day)!.set(r.service, num(r.total));
    serviceTotals.set(
      r.service,
      (serviceTotals.get(r.service) ?? 0) + num(r.total),
    );
  }

  // top 6 services, rest bucketed as "Other"
  const top = [...serviceTotals.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([s]) => s);

  const points: {
    day: string;
    total: number;
    [k: string]: number | string;
  }[] = [];
  const cursor = new Date(start + "T00:00:00Z");
  const endD = new Date();
  endD.setUTCHours(0, 0, 0, 0);
  while (cursor <= endD) {
    const day = dayStr(cursor);
    const svcMap = current.get(day);
    let total = 0;
    const point: { day: string; total: number; [k: string]: number | string } =
      { day, total: 0 };
    let other = 0;
    for (const [svc, v] of svcMap ?? []) {
      total += v;
      if (top.includes(svc)) point[svc] = Math.round(v * 100) / 100;
      else other += v;
    }
    point["Other"] = Math.round(other * 100) / 100;
    point.total = Math.round(total * 100) / 100;
    points.push(point);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  // previous-window daily series for the ghost comparison line
  const prevMap = new Map<string, number>();
  for (const r of rows) {
    if (r.day >= start) continue;
    prevMap.set(r.day, (prevMap.get(r.day) ?? 0) + num(r.total));
  }
  const pc = new Date(prevStart + "T00:00:00Z");
  const pe = new Date(prevEnd + "T00:00:00Z");
  while (pc < pe) {
    prevDaily.push(Math.round((prevMap.get(dayStr(pc)) ?? 0) * 100) / 100);
    pc.setUTCDate(pc.getUTCDate() + 1);
  }

  return { points, prevDaily, topServices: top };
}

/** Aggregated spend grouped by a dimension, current vs previous window. */
export async function breakdown(
  f: CostFilter,
  dim: "service" | "environment" | "team" | "provider",
) {
  const db = getDb();
  const { start, end, prevStart, prevEnd } = windowFor(f.days);
  const col = costRecords[dim];

  const run = (from: string, toExclusive?: string) =>
    db
      .select({ key: col, total: sql<string>`sum(${costRecords.costUsd})` })
      .from(costRecords)
      .where(whereFor(f, from, toExclusive))
      .groupBy(col);

  const [cur, prev] = await Promise.all([
    run(start),
    run(prevStart, prevEnd),
  ]);
  void end;

  const prevMap = new Map(prev.map((r) => [r.key, num(r.total)]));
  const curTotal = cur.reduce((a, r) => a + num(r.total), 0);

  return cur
    .map((r) => {
      const c = num(r.total);
      const p = prevMap.get(r.key) ?? 0;
      return {
        key: r.key,
        current: Math.round(c * 100) / 100,
        previous: Math.round(p * 100) / 100,
        deltaPct: p > 0 ? Math.round(((c - p) / p) * 1000) / 10 : null,
        share: curTotal > 0 ? Math.round((c / curTotal) * 1000) / 10 : 0,
      };
    })
    .sort((a, b) => b.current - a.current);
}

export async function summary(f: CostFilter) {
  const db = getDb();
  const { start, prevStart, prevEnd } = windowFor(f.days);
  const now = new Date();
  const month = dayStr(now).slice(0, 7);
  const monthStart = month + "-01";

  const totalIn = async (from: string, toExclusive?: string) => {
    const [r] = await db
      .select({ total: sql<string>`coalesce(sum(${costRecords.costUsd}),0)` })
      .from(costRecords)
      .where(whereFor(f, from, toExclusive));
    return num(r?.total);
  };

  const [currentTotal, previousTotal, monthToDate, budgetRows, openAnoms, recs] =
    await Promise.all([
      totalIn(start),
      totalIn(prevStart, prevEnd),
      totalIn(monthStart),
      db.select().from(budgets).where(eq(budgets.month, month)),
      db
        .select({ n: sql<number>`count(*)` })
        .from(anomalies)
        .where(eq(anomalies.status, "open")),
      db
        .select({
          monthlySavingsUsd: recommendations.monthlySavingsUsd,
          status: recommendations.status,
        })
        .from(recommendations),
    ]);

  const today = new Date();
  const dayOfMonth = today.getUTCDate();
  const daysInMonth = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 0),
  ).getUTCDate();
  const monthForecast = (monthToDate / Math.max(dayOfMonth, 1)) * daysInMonth;
  const budgetTotal = budgetRows.reduce((a, b) => a + num(b.amountUsd), 0);
  const dailyAvg = currentTotal / f.days;

  const potential = recs
    .filter((r) => r.status === "open" || r.status === "in_progress")
    .reduce((a, r) => a + num(r.monthlySavingsUsd), 0);
  const realized = recs
    .filter((r) => r.status === "applied")
    .reduce((a, r) => a + num(r.monthlySavingsUsd), 0);

  // sparkline: reuse daily trend total series
  const trend = await dailyTrend(f);

  return {
    currentTotal: Math.round(currentTotal * 100) / 100,
    previousTotal: Math.round(previousTotal * 100) / 100,
    deltaPct:
      previousTotal > 0
        ? Math.round(((currentTotal - previousTotal) / previousTotal) * 1000) /
          10
        : null,
    dailyAvg: Math.round(dailyAvg * 100) / 100,
    monthToDate: Math.round(monthToDate * 100) / 100,
    monthForecast: Math.round(monthForecast * 100) / 100,
    budgetTotal: Math.round(budgetTotal * 100) / 100,
    budgetUsedPct:
      budgetTotal > 0
        ? Math.round((monthToDate / budgetTotal) * 1000) / 10
        : null,
    openAnomalies: Number(openAnoms[0]?.n ?? 0),
    potentialMonthlySavings: Math.round(potential * 100) / 100,
    realizedMonthlySavings: Math.round(realized * 100) / 100,
    currency: "USD" as const,
    sparkline: trend.points.map((p) => p.total),
  };
}

export async function serviceDetail(f: CostFilter, service: string) {
  const db = getDb();
  const { start, prevStart } = windowFor(f.days);
  const scoped: CostFilter = { ...f };
  const base = whereFor(scoped, prevStart);
  const conds = and(base, eq(costRecords.service, service))!;

  const rows = await db
    .select({
      day: costRecords.day,
      env: costRecords.environment,
      total: sql<string>`sum(${costRecords.costUsd})`,
    })
    .from(costRecords)
    .where(conds)
    .groupBy(costRecords.day, costRecords.environment)
    .orderBy(costRecords.day);

  const daily: { day: string; total: number }[] = [];
  const byDay = new Map<string, number>();
  let current = 0;
  let previous = 0;
  const envSplit = new Map<string, number>();
  for (const r of rows) {
    const v = num(r.total);
    if (r.day >= start) {
      byDay.set(r.day, (byDay.get(r.day) ?? 0) + v);
      current += v;
      envSplit.set(r.env, (envSplit.get(r.env) ?? 0) + v);
    } else {
      previous += v;
    }
  }
  const cursor = new Date(start + "T00:00:00Z");
  const endD = new Date();
  endD.setUTCHours(0, 0, 0, 0);
  while (cursor <= endD) {
    const day = dayStr(cursor);
    daily.push({
      day,
      total: Math.round((byDay.get(day) ?? 0) * 100) / 100,
    });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  const res = await db
    .select()
    .from(resources)
    .where(eq(resources.service, service))
    .orderBy(desc(resources.monthlyCostUsd))
    .limit(8);

  const relatedAnomalies = await db
    .select()
    .from(anomalies)
    .where(eq(anomalies.service, service))
    .orderBy(desc(anomalies.day))
    .limit(5);

  return {
    service,
    daily,
    current: Math.round(current * 100) / 100,
    previous: Math.round(previous * 100) / 100,
    deltaPct:
      previous > 0
        ? Math.round(((current - previous) / previous) * 1000) / 10
        : null,
    envSplit: [...envSplit.entries()].map(([key, v]) => ({
      key,
      total: Math.round(v * 100) / 100,
    })),
    resources: res,
    anomalies: relatedAnomalies,
  };
}

export async function topResources(f: CostFilter, limit = 15) {
  const db = getDb();
  const conds: SQL<unknown>[] = [];
  if (f.environment !== "all")
    conds.push(eq(resources.environment, f.environment));
  if (f.provider !== "all") conds.push(eq(resources.provider, f.provider));
  const where = conds.length ? and(...conds) : undefined;
  return db
    .select()
    .from(resources)
    .where(where)
    .orderBy(desc(resources.monthlyCostUsd))
    .limit(limit);
}
