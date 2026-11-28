import { describe, expect, it } from "vitest";
import {
  DEFAULT_DETECTOR_OPTIONS,
  detectFromDailySeries,
  type DailySeriesRow,
} from "../api/jobs/detector";

/** Build n days of flat spend ending at `endDay`, with optional spikes. */
function series(
  days: number,
  daily: number,
  endDay = "2026-11-25",
  spikes: Record<number, number> = {}, // index -> absolute total
): DailySeriesRow[] {
  const end = new Date(endDay + "T00:00:00Z");
  const rows: DailySeriesRow[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(end);
    d.setUTCDate(d.getUTCDate() - i);
    const idx = days - 1 - i;
    rows.push({
      day: d.toISOString().slice(0, 10),
      total: spikes[idx] ?? daily,
    });
  }
  return rows;
}

describe("detectFromDailySeries", () => {
  it("flags a 3x spike well above baseline", () => {
    const s = series(30, 100, "2026-11-25", { 25: 320 });
    const hits = detectFromDailySeries(s);
    expect(hits).toHaveLength(1);
    expect(hits[0].day).toBe("2026-11-21");
    expect(hits[0].deltaPct).toBeCloseTo(220, 0);
    expect(hits[0].severity).toBe("critical");
    expect(hits[0].expectedUsd).toBeCloseTo(100, 1);
  });

  it("stays silent on flat spend", () => {
    expect(detectFromDailySeries(series(30, 100))).toHaveLength(0);
  });

  it("stays silent on gentle upward trend (growth is not an anomaly)", () => {
    const s = series(30, 100).map((r, i) => ({ ...r, total: 100 + i * 2 }));
    expect(detectFromDailySeries(s)).toHaveLength(0);
  });

  it("ignores percentage blowups below the absolute floor", () => {
    // $2/day service spiking 5x = $8 excess — noise, not a page
    const s = series(30, 2, "2026-11-25", { 25: 10 });
    expect(detectFromDailySeries(s)).toHaveLength(0);
  });

  it("ignores small absolute wiggles below the relative threshold", () => {
    const s = series(30, 1000, "2026-11-25", { 25: 1500 }); // +50%
    expect(detectFromDailySeries(s)).toHaveLength(0);
  });

  it("does not flag before enough baseline history exists", () => {
    const s = series(30, 100, "2026-11-25", { 3: 500 });
    expect(detectFromDailySeries(s)).toHaveLength(0);
  });

  it("a spike raises the baseline for subsequent days (no echo flags)", () => {
    // spike day followed by normal days: only the spike day flags
    const s = series(30, 100, "2026-11-25", { 20: 400 });
    const hits = detectFromDailySeries(s);
    expect(hits).toHaveLength(1);
    expect(hits[0].day).toBe("2026-11-16");
  });

  it("severity ladder: 100–149% warning, >=150% critical, 80–99% info", () => {
    const opts = DEFAULT_DETECTOR_OPTIONS;
    const s1 = series(30, 100, "2026-11-25", { 25: 245 }); // +145%
    const s2 = series(30, 100, "2026-11-25", { 25: 190 }); // +90%
    expect(detectFromDailySeries(s1, opts)[0].severity).toBe("warning");
    expect(detectFromDailySeries(s2, opts)[0].severity).toBe("info");
  });
});
