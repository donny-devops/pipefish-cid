/**
 * Cost anomaly detector.
 *
 * Pure detection core (`detectFromDailySeries`) is dependency-free and unit
 * tested; `runDetection` wires it to the database. The job is idempotent: the
 * anomalies table carries a unique key on (day, provider, service,
 * environment), and re-runs upsert rather than duplicate.
 *
 * Method: for each (provider, service, environment) series, compare each
 * day's spend against the mean of the trailing `baselineDays` (excluding the
 * day itself). Flag when BOTH guards trip:
 *   - relative: delta >= minDeltaPct       (kills noise on tiny spend)
 *   - absolute: excess >= minExcessUsd/day (kills percentage blowups on $2 services)
 */
import { and, eq, gte, sql } from "drizzle-orm";
import { getDb } from "../queries/connection";
import { anomalies, costRecords } from "@db/schema";
import { log } from "../lib/logger";

export interface DetectorOptions {
  baselineDays: number;
  minDeltaPct: number;
  minExcessUsd: number;
  /** how many trailing days (incl. today) to scan */
  scanDays: number;
}

export const DEFAULT_DETECTOR_OPTIONS: DetectorOptions = {
  baselineDays: 14,
  minDeltaPct: 80,
  minExcessUsd: 25,
  scanDays: 30,
};

export interface DailySeriesRow {
  day: string; // YYYY-MM-DD, ascending
  total: number;
}

export interface Detection {
  day: string;
  expectedUsd: number;
  actualUsd: number;
  deltaPct: number;
  severity: "critical" | "warning" | "info";
}

/** Core algorithm — pure, exported for tests. */
export function detectFromDailySeries(
  series: DailySeriesRow[],
  opts: DetectorOptions = DEFAULT_DETECTOR_OPTIONS,
): Detection[] {
  const out: Detection[] = [];
  for (let i = 0; i < series.length; i++) {
    const windowStart = Math.max(0, i - opts.baselineDays);
    const baseline = series.slice(windowStart, i);
    if (baseline.length < Math.min(7, opts.baselineDays)) continue; // not enough history
    const expected =
      baseline.reduce((a, r) => a + r.total, 0) / baseline.length;
    const actual = series[i].total;
    const excess = actual - expected;
    if (expected <= 0 || excess < opts.minExcessUsd) continue;
    const deltaPct = (excess / expected) * 100;
    if (deltaPct < opts.minDeltaPct) continue;
    out.push({
      day: series[i].day,
      expectedUsd: Math.round(expected * 100) / 100,
      actualUsd: Math.round(actual * 100) / 100,
      deltaPct: Math.round(deltaPct * 10) / 10,
      severity: deltaPct >= 150 ? "critical" : deltaPct >= 100 ? "warning" : "info",
    });
  }
  return out;
}

function summaryFor(
  service: string,
  provider: string,
  environment: string,
  d: Detection,
): string {
  return (
    `Automated detector: ${provider.toUpperCase()} ${service} (${environment}) ` +
    `spent $${d.actualUsd.toFixed(2)} vs a ${DEFAULT_DETECTOR_OPTIONS.baselineDays}-day baseline ` +
    `of $${d.expectedUsd.toFixed(2)} (+${d.deltaPct.toFixed(0)}%). ` +
    `Common causes: unscheduled deploy or scaling event, retry storm, missing ` +
    `lifecycle rule, or a query/job scanning more data than usual. ` +
    `Check recent deploys and the service's cost-driver tags.`
  );
}

/**
 * Scan recent cost records and persist newly detected anomalies.
 * Returns how many new anomalies were written.
 */
export async function runDetection(
  opts: DetectorOptions = DEFAULT_DETECTOR_OPTIONS,
  now: Date = new Date(),
): Promise<{ scanned: number; inserted: number }> {
  const db = getDb();
  const scanFrom = new Date(now);
  scanFrom.setUTCHours(0, 0, 0, 0);
  scanFrom.setUTCDate(scanFrom.getUTCDate() - (opts.scanDays + opts.baselineDays));
  const scanFromStr = scanFrom.toISOString().slice(0, 10);
  const detectFromStr = new Date(now);
  detectFromStr.setUTCHours(0, 0, 0, 0);
  detectFromStr.setUTCDate(detectFromStr.getUTCDate() - opts.scanDays);
  const detectFrom = detectFromStr.toISOString().slice(0, 10);

  const rows = await db
    .select({
      day: costRecords.day,
      provider: costRecords.provider,
      service: costRecords.service,
      environment: costRecords.environment,
      total: sql<string>`sum(${costRecords.costUsd})`,
    })
    .from(costRecords)
    .where(gte(costRecords.day, scanFromStr))
    .groupBy(
      costRecords.day,
      costRecords.provider,
      costRecords.service,
      costRecords.environment,
    )
    .orderBy(costRecords.day);

  // group into series per (provider, service, environment)
  const seriesByKey = new Map<string, DailySeriesRow[]>();
  const metaByKey = new Map<
    string,
    { provider: string; service: string; environment: string }
  >();
  for (const r of rows) {
    const key = `${r.provider}|${r.service}|${r.environment}`;
    if (!seriesByKey.has(key)) {
      seriesByKey.set(key, []);
      metaByKey.set(key, {
        provider: r.provider,
        service: r.service,
        environment: r.environment,
      });
    }
    seriesByKey.get(key)!.push({ day: r.day, total: Number(r.total) });
  }

  let inserted = 0;
  for (const [key, series] of seriesByKey) {
    const meta = metaByKey.get(key)!;
    const detections = detectFromDailySeries(series, opts).filter(
      (d) => d.day >= detectFrom,
    );
    for (const d of detections) {
      // idempotent: skip if an anomaly already exists for this exact key+day
      const existing = await db
        .select({ id: anomalies.id })
        .from(anomalies)
        .where(
          and(
            eq(anomalies.day, d.day),
            eq(anomalies.provider, meta.provider as "aws" | "azure" | "gcp"),
            eq(anomalies.service, meta.service),
            eq(
              anomalies.environment,
              meta.environment as "prod" | "staging" | "dev",
            ),
          ),
        )
        .limit(1);
      if (existing.length > 0) continue;
      await db.insert(anomalies).values({
        day: d.day,
        provider: meta.provider as "aws" | "azure" | "gcp",
        service: meta.service,
        environment: meta.environment as "prod" | "staging" | "dev",
        expectedUsd: d.expectedUsd.toFixed(2),
        actualUsd: d.actualUsd.toFixed(2),
        deltaPct: d.deltaPct.toFixed(1),
        severity: d.severity,
        status: "open",
        summary: summaryFor(meta.service, meta.provider, meta.environment, d),
      });
      inserted++;
    }
  }

  log.info("anomaly detection run", {
    scanned: seriesByKey.size,
    inserted,
    opts,
  });
  return { scanned: seriesByKey.size, inserted };
}

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;

/** Start the recurring detector. Returns a stop function (for tests). */
export function startDetectionSchedule(): () => void {
  const run = () =>
    runDetection().catch((err) =>
      log.error("scheduled anomaly detection failed", {
        error: err instanceof Error ? err.message : String(err),
        stack: err instanceof Error ? err.stack : undefined,
      }),
    );
  void run(); // run once at boot
  const timer = setInterval(run, SIX_HOURS_MS);
  timer.unref?.();
  return () => clearInterval(timer);
}
