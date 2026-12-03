/**
 * Anomaly detection over daily cost series.
 *
 * `detectFromDailySeries` is pure: it takes points, returns detections, and
 * touches no I/O. All side effects (reads/writes) live in `runDetection`.
 */
import { asc } from "drizzle-orm";
import { getDb } from "../queries/connection";
import { anomalies, costDaily } from "@db/schema";

export type DailyPoint = {
  /** ISO day, e.g. "2025-11-30". */
  date: string;
  amountCents: number;
};

export type Severity = "low" | "medium" | "high" | "critical";

export type Detection = {
  date: string;
  expectedCents: number;
  observedCents: number;
  /** Signed percent deviation from the baseline mean. */
  deltaPct: number;
  severity: Severity;
};

const BASELINE_WINDOW = 7;
const Z_THRESHOLD = 2.5;
const MIN_ABS_DELTA_CENTS = 500; // ignore noise under $5/day

function mean(values: number[]): number {
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

function stddev(values: number[], avg: number): number {
  const variance =
    values.reduce((sum, v) => sum + (v - avg) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

function severityFor(deltaPct: number): Severity {
  const abs = Math.abs(deltaPct);
  if (abs >= 100) return "critical";
  if (abs >= 50) return "high";
  if (abs >= 25) return "medium";
  return "low";
}

/**
 * Compare each point against the trailing 7-day baseline. A point is flagged
 * when it deviates by at least Z_THRESHOLD standard deviations AND at least
 * MIN_ABS_DELTA_CENTS in absolute terms.
 */
export function detectFromDailySeries(series: DailyPoint[]): Detection[] {
  const sorted = [...series].sort((a, b) => a.date.localeCompare(b.date));
  const detections: Detection[] = [];

  for (let i = BASELINE_WINDOW; i < sorted.length; i++) {
    const baseline = sorted
      .slice(i - BASELINE_WINDOW, i)
      .map((p) => p.amountCents);
    const avg = mean(baseline);
    // A perfectly flat baseline makes any deviation anomalous; fall back to a
    // small epsilon so z stays finite instead of dividing by zero.
    const sigma = Math.max(stddev(baseline, avg), avg * 0.05, 1);
    const observed = sorted[i].amountCents;
    const z = (observed - avg) / sigma;
    const deltaPct =
      avg === 0 ? (observed > 0 ? 100 : 0) : ((observed - avg) / avg) * 100;

    if (z >= Z_THRESHOLD && observed - avg >= MIN_ABS_DELTA_CENTS) {
      detections.push({
        date: sorted[i].date,
        expectedCents: Math.round(avg),
        observedCents: observed,
        deltaPct: Math.round(deltaPct * 100) / 100,
        severity: severityFor(deltaPct),
      });
    }
  }

  return detections;
}

type SeriesKey = { provider: string; service: string };

/** Scan all stored cost telemetry and persist newly detected anomalies. */
export async function runDetection(): Promise<{
  scanned: number;
  inserted: number;
}> {
  const db = getDb();

  const rows = await db
    .select()
    .from(costDaily)
    .orderBy(asc(costDaily.usageDate));

  const seriesMap = new Map<string, { key: SeriesKey; points: typeof rows }>();
  for (const row of rows) {
    const mapKey = `${row.provider}${row.service}`;
    const entry = seriesMap.get(mapKey) ?? {
      key: { provider: row.provider, service: row.service },
      points: [],
    };
    entry.points.push(row);
    seriesMap.set(mapKey, entry);
  }

  const existing = await db
    .select({
      provider: anomalies.provider,
      service: anomalies.service,
      usageDate: anomalies.usageDate,
    })
    .from(anomalies);
  const seen = new Set(
    existing.map((e) => `${e.provider}${e.service}${e.usageDate}`),
  );

  const toInsert: (typeof anomalies.$inferInsert)[] = [];
  for (const { key, points } of seriesMap.values()) {
    const detections = detectFromDailySeries(
      points.map((p) => ({ date: p.usageDate, amountCents: p.amountCents })),
    );
    for (const d of detections) {
      const dedupeKey = `${key.provider}${key.service}${d.date}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      toInsert.push({
        costDailyId:
          points.find((p) => p.usageDate === d.date)?.id ?? null,
        provider: key.provider,
        service: key.service,
        usageDate: d.date,
        expectedCents: d.expectedCents,
        observedCents: d.observedCents,
        deltaPct: d.deltaPct,
        severity: d.severity,
      });
    }
  }

  if (toInsert.length > 0) {
    await db.insert(anomalies).values(toInsert);
  }

  return { scanned: seriesMap.size, inserted: toInsert.length };
}
