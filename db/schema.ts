import {
  bigint,
  date,
  double,
  int,
  mysqlEnum,
  mysqlTable,
  serial,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

/** One row per (provider, service, day) — the atomic unit of cost telemetry. */
export const costDaily = mysqlTable(
  "cost_daily",
  {
    id: serial("id").primaryKey(),
    provider: varchar("provider", { length: 32 }).notNull(),
    service: varchar("service", { length: 128 }).notNull(),
    usageDate: date("usage_date", { mode: "string" }).notNull(),
    amountCents: int("amount_cents").notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("USD"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("cost_daily_series_day_idx").on(
      t.provider,
      t.service,
      t.usageDate,
    ),
  ],
);

/** Anomaly raised by the detector when a daily figure breaks its baseline. */
export const anomalies = mysqlTable("anomalies", {
  id: serial("id").primaryKey(),
  costDailyId: bigint("cost_daily_id", { mode: "number", unsigned: true })
    .references(() => costDaily.id),
  provider: varchar("provider", { length: 32 }).notNull(),
  service: varchar("service", { length: 128 }).notNull(),
  usageDate: date("usage_date", { mode: "string" }).notNull(),
  expectedCents: int("expected_cents").notNull(),
  observedCents: int("observed_cents").notNull(),
  /** Signed percent deviation from the baseline mean, e.g. 47.5 = +47.5%. */
  deltaPct: double("delta_pct").notNull(),
  severity: mysqlEnum("severity", ["low", "medium", "high", "critical"])
    .notNull(),
  status: mysqlEnum("status", ["open", "acknowledged", "resolved"])
    .notNull()
    .default("open"),
  detectedAt: timestamp("detected_at").notNull().defaultNow(),
});

/** A concrete cost-reduction action tracked through the savings workflow. */
export const savingsActions = mysqlTable("savings_actions", {
  id: serial("id").primaryKey(),
  title: varchar("title", { length: 255 }).notNull(),
  provider: varchar("provider", { length: 32 }).notNull(),
  monthlySavingsCents: int("monthly_savings_cents").notNull(),
  status: mysqlEnum("status", ["suggested", "in_progress", "done"])
    .notNull()
    .default("suggested"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export type CostDaily = typeof costDaily.$inferSelect;
export type NewCostDaily = typeof costDaily.$inferInsert;
export type Anomaly = typeof anomalies.$inferSelect;
export type NewAnomaly = typeof anomalies.$inferInsert;
export type SavingsAction = typeof savingsActions.$inferSelect;
export type NewSavingsAction = typeof savingsActions.$inferInsert;
