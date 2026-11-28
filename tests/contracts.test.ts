import { describe, expect, it } from "vitest";
import { z } from "zod";
import { costFilterSchema } from "../contracts/types";

describe("costFilterSchema", () => {
  it("accepts a fully populated valid filter", () => {
    const f = costFilterSchema.parse({
      days: 30,
      environment: "prod",
      provider: "aws",
      team: "data",
    });
    expect(f.days).toBe(30);
    expect(f.environment).toBe("prod");
  });

  it("defaults dimension filters to all", () => {
    const f = costFilterSchema.parse({ days: 7 });
    expect(f.environment).toBe("all");
    expect(f.provider).toBe("all");
    expect(f.team).toBe("all");
  });

  it("rejects non-standard windows", () => {
    expect(() => costFilterSchema.parse({ days: 45 })).toThrow(z.ZodError);
  });

  it("rejects unknown enum values", () => {
    expect(() =>
      costFilterSchema.parse({ days: 30, provider: "oracle" }),
    ).toThrow(z.ZodError);
    expect(() =>
      costFilterSchema.parse({ days: 30, environment: "production" }),
    ).toThrow(z.ZodError);
  });

  it("rejects string-injection attempts in filter fields", () => {
    expect(() =>
      costFilterSchema.parse({ days: 30, team: "'; DROP TABLE cost_records;--" }),
    ).toThrow(z.ZodError);
  });
});
