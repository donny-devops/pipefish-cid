import { describe, expect, it } from "vitest";
import { windowFor } from "../api/queries/metrics";

const NOW = new Date("2026-11-25T15:30:00Z"); // mid-day: must snap to UTC midnight

describe("windowFor", () => {
  it("7-day window ends today (inclusive) and starts 6 days back", () => {
    const w = windowFor(7, NOW);
    expect(w.end).toBe("2026-11-25");
    expect(w.start).toBe("2026-11-19");
  });

  it("30-day window spans exactly 30 calendar days", () => {
    const w = windowFor(30, NOW);
    expect(w.start).toBe("2026-10-27");
    expect(w.end).toBe("2026-11-25");
  });

  it("previous window is contiguous and equal-length", () => {
    const w = windowFor(30, NOW);
    expect(w.prevEnd).toBe(w.start); // no gap, no overlap
    expect(w.prevStart).toBe("2026-09-27");
  });

  it("crosses month and year boundaries correctly", () => {
    const w = windowFor(90, new Date("2026-01-15T08:00:00Z"));
    expect(w.end).toBe("2026-01-15");
    expect(w.start).toBe("2025-10-18");
  });

  it("handles leap day", () => {
    const w = windowFor(7, new Date("2024-03-01T12:00:00Z"));
    expect(w.start).toBe("2024-02-24"); // includes Feb 29
  });
});
