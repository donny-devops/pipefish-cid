import {
  mysqlTable,
  mysqlEnum,
  serial,
  varchar,
  text,
  date,
  decimal,
  int,
  index,
  uniqueIndex,
} from "drizzle-orm/mysql-core";

/**
 * Daily cloud cost line items (one row per provider/service/env/team/day).
 * Seeded with 120 days of synthetic-but-realistic spend.
 */
export const costRecords = mysqlTable(
  "cost_records",
  {
    id: serial("id").primaryKey(),
    day: date("day", { mode: "string" }).notNull(),
    provider: mysqlEnum("provider", ["aws", "azure", "gcp"]).notNull(),
    service: varchar("service", { length: 64 }).notNull(),
    environment: mysqlEnum("environment", ["prod", "staging", "dev"]).notNull(),
    team: varchar("team", { length: 64 }).notNull(),
    region: varchar("region", { length: 32 }).notNull(),
    costUsd: decimal("cost_usd", { precision: 10, scale: 2 }).notNull(),
  },
  (t) => [
    index("idx_cost_day").on(t.day),
    index("idx_cost_service").on(t.service),
    index("idx_cost_env").on(t.environment),
  ],
);

/** Monthly budget per team. */
export const budgets = mysqlTable("budgets", {
  id: serial("id").primaryKey(),
  month: varchar("month", { length: 7 }).notNull(), // YYYY-MM
  team: varchar("team", { length: 64 }).notNull(),
  amountUsd: decimal("amount_usd", { precision: 10, scale: 2 }).notNull(),
});

/** Detected spend anomalies (rule-based detector output). */
export const anomalies = mysqlTable(
  "anomalies",
  {
    id: serial("id").primaryKey(),
    day: date("day", { mode: "string" }).notNull(),
    provider: mysqlEnum("provider", ["aws", "azure", "gcp"]).notNull(),
    service: varchar("service", { length: 64 }).notNull(),
    environment: mysqlEnum("environment", ["prod", "staging", "dev"]).notNull(),
    expectedUsd: decimal("expected_usd", { precision: 10, scale: 2 }).notNull(),
    actualUsd: decimal("actual_usd", { precision: 10, scale: 2 }).notNull(),
    deltaPct: decimal("delta_pct", { precision: 6, scale: 1 }).notNull(),
    severity: mysqlEnum("severity", ["critical", "warning", "info"]).notNull(),
    status: mysqlEnum("status", ["open", "acknowledged", "resolved"])
      .notNull()
      .default("open"),
    summary: text("summary").notNull(),
  },
  (t) => [
    index("idx_anomaly_day").on(t.day),
    uniqueIndex("uq_anomaly_key").on(t.day, t.provider, t.service, t.environment),
  ],
);

/** FinOps optimization recommendations. */
export const recommendations = mysqlTable("recommendations", {
  id: serial("id").primaryKey(),
  title: varchar("title", { length: 160 }).notNull(),
  category: mysqlEnum("category", [
    "rightsizing",
    "idle",
    "commitment",
    "storage",
    "network",
  ]).notNull(),
  provider: mysqlEnum("provider", ["aws", "azure", "gcp"]).notNull(),
  service: varchar("service", { length: 64 }).notNull(),
  monthlySavingsUsd: decimal("monthly_savings_usd", {
    precision: 10,
    scale: 2,
  }).notNull(),
  effort: mysqlEnum("effort", ["low", "medium", "high"]).notNull(),
  status: mysqlEnum("status", ["open", "in_progress", "applied", "dismissed"])
    .notNull()
    .default("open"),
  detail: text("detail").notNull(),
});

/** Top cost-driving resources with utilization signal. */
export const resources = mysqlTable(
  "resources",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 96 }).notNull(),
    provider: mysqlEnum("provider", ["aws", "azure", "gcp"]).notNull(),
    service: varchar("service", { length: 64 }).notNull(),
    environment: mysqlEnum("environment", ["prod", "staging", "dev"]).notNull(),
    region: varchar("region", { length: 32 }).notNull(),
    monthlyCostUsd: decimal("monthly_cost_usd", {
      precision: 10,
      scale: 2,
    }).notNull(),
    cpuUtilizationPct: int("cpu_utilization_pct").notNull(),
    state: mysqlEnum("state", ["running", "idle", "stopped"]).notNull(),
  },
  (t) => [index("idx_resource_cost").on(t.monthlyCostUsd)],
);
