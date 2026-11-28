import { z } from "zod";

export const costFilterSchema = z.object({
  /** trailing window in days ending today */
  days: z.union([z.literal(7), z.literal(30), z.literal(90), z.literal(120)]),
  environment: z.enum(["all", "prod", "staging", "dev"]).default("all"),
  provider: z.enum(["all", "aws", "azure", "gcp"]).default("all"),
  team: z
    .enum(["all", "platform", "data", "backend", "frontend", "ml"])
    .default("all"),
});

export type CostFilter = z.infer<typeof costFilterSchema>;

export interface DailyPoint {
  day: string;
  total: number;
  [service: string]: number | string;
}

export interface BreakdownRow {
  key: string;
  current: number;
  previous: number;
  deltaPct: number | null;
  share: number;
}

export interface Summary {
  currentTotal: number;
  previousTotal: number;
  deltaPct: number | null;
  dailyAvg: number;
  monthToDate: number;
  monthForecast: number;
  budgetTotal: number;
  budgetUsedPct: number | null;
  openAnomalies: number;
  potentialMonthlySavings: number;
  realizedMonthlySavings: number;
  currency: "USD";
  sparkline: number[];
}
