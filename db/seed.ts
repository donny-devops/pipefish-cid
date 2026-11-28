import { getDb } from "../api/queries/connection";
import {
  costRecords,
  budgets,
  anomalies,
  recommendations,
  resources,
} from "./schema";

/** Deterministic PRNG so every fresh deploy seeds the same demo dataset. */
function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261125);

const DAYS = 120;

interface ServiceDef {
  provider: "aws" | "azure" | "gcp";
  service: string;
  team: string;
  region: string;
  /** daily baseline in USD for prod */
  base: number;
  /** weekly seasonality strength 0..1 (weekday peak) */
  season: number;
  /** daily growth trend pct */
  trend: number;
  envWeights: { prod: number; staging: number; dev: number };
}

const SERVICES: ServiceDef[] = [
  { provider: "aws", service: "EC2", team: "platform", region: "us-east-1", base: 412, season: 0.35, trend: 0.0012, envWeights: { prod: 1, staging: 0.22, dev: 0.14 } },
  { provider: "aws", service: "EKS", team: "platform", region: "us-east-1", base: 268, season: 0.3, trend: 0.002, envWeights: { prod: 1, staging: 0.3, dev: 0.18 } },
  { provider: "aws", service: "RDS", team: "data", region: "us-east-1", base: 236, season: 0.12, trend: 0.0008, envWeights: { prod: 1, staging: 0.35, dev: 0 } },
  { provider: "aws", service: "S3", team: "data", region: "us-east-1", base: 118, season: 0.05, trend: 0.0035, envWeights: { prod: 1, staging: 0.12, dev: 0.06 } },
  { provider: "aws", service: "Lambda", team: "backend", region: "us-east-1", base: 64, season: 0.45, trend: 0.0025, envWeights: { prod: 1, staging: 0.25, dev: 0.2 } },
  { provider: "aws", service: "CloudFront", team: "frontend", region: "global", base: 92, season: 0.5, trend: 0.0015, envWeights: { prod: 1, staging: 0, dev: 0 } },
  { provider: "azure", service: "Virtual Machines", team: "backend", region: "eastus", base: 188, season: 0.4, trend: 0.0005, envWeights: { prod: 1, staging: 0.4, dev: 0.3 } },
  { provider: "azure", service: "Azure SQL", team: "data", region: "eastus", base: 144, season: 0.15, trend: 0.0006, envWeights: { prod: 1, staging: 0.3, dev: 0 } },
  { provider: "azure", service: "AKS", team: "platform", region: "eastus", base: 122, season: 0.3, trend: 0.001, envWeights: { prod: 1, staging: 0.35, dev: 0.22 } },
  { provider: "gcp", service: "Compute Engine", team: "ml", region: "us-central1", base: 214, season: 0.25, trend: 0.004, envWeights: { prod: 1, staging: 0.15, dev: 0.35 } },
  { provider: "gcp", service: "BigQuery", team: "data", region: "us-central1", base: 156, season: 0.55, trend: 0.0028, envWeights: { prod: 1, staging: 0.1, dev: 0.08 } },
  { provider: "gcp", service: "GKE", team: "ml", region: "us-central1", base: 98, season: 0.3, trend: 0.003, envWeights: { prod: 1, staging: 0.2, dev: 0.25 } },
];

/** Injected incident windows: day offsets (from start) + multiplier per service. */
const SPIKES: { offset: number; service: string; mult: number }[] = [
  { offset: 96, service: "BigQuery", mult: 3.1 },
  { offset: 101, service: "EC2", mult: 2.4 },
  { offset: 108, service: "Lambda", mult: 2.9 },
  { offset: 112, service: "S3", mult: 1.9 },
  { offset: 116, service: "Compute Engine", mult: 2.2 },
];

function isoDay(d: Date) {
  return d.toISOString().slice(0, 10);
}

async function seed() {
  const db = getDb();
  console.log("Seeding PipeFish CID demo dataset...");

  await db.delete(costRecords);
  await db.delete(budgets);
  await db.delete(anomalies);
  await db.delete(recommendations);
  await db.delete(resources);

  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const rows: (typeof costRecords.$inferInsert)[] = [];

  for (let offset = 0; offset < DAYS; offset++) {
    const d = new Date(today);
    d.setUTCDate(d.getUTCDate() - (DAYS - 1 - offset));
    const dow = d.getUTCDay(); // 0 Sun .. 6 Sat
    const weekdayFactor = 1 + (dow === 0 || dow === 6 ? -0.28 : 0.08);

    for (const svc of SERVICES) {
      const spike = SPIKES.find(
        (s) => s.offset === offset && s.service === svc.service,
      );
      for (const [env, weight] of Object.entries(svc.envWeights) as [
        "prod" | "staging" | "dev",
        number,
      ][]) {
        if (weight === 0) continue;
        const trendFactor = 1 + svc.trend * offset;
        const seasonFactor =
          1 + svc.season * (weekdayFactor - 1) * (env === "prod" ? 1 : 0.7);
        const noise = 0.9 + rand() * 0.2;
        let cost = svc.base * weight * trendFactor * seasonFactor * noise;
        if (spike && env === "prod") cost *= spike.mult;
        rows.push({
          day: isoDay(d),
          provider: svc.provider,
          service: svc.service,
          environment: env,
          team: svc.team,
          region: svc.region,
          costUsd: cost.toFixed(2),
        });
      }
    }
  }

  // batch insert (MySQL parameter limits)
  const CHUNK = 500;
  for (let i = 0; i < rows.length; i += CHUNK) {
    await db.insert(costRecords).values(rows.slice(i, i + CHUNK));
  }
  console.log(`  cost_records: ${rows.length} rows`);

  const month = isoDay(today).slice(0, 7);
  await db.insert(budgets).values([
    { month, team: "platform", amountUsd: "27500.00" },
    { month, team: "data", amountUsd: "21000.00" },
    { month, team: "backend", amountUsd: "12500.00" },
    { month, team: "frontend", amountUsd: "3500.00" },
    { month, team: "ml", amountUsd: "16000.00" },
  ]);

  // NOTE: anomalies are intentionally NOT seeded. The real detector
  // (api/jobs/detector.ts) discovers the injected spike windows above from the
  // cost_records series — run `npx tsx api/jobs/run-detector.ts` or boot the
  // server (it runs detection on start) to populate the feed.

  await db.insert(recommendations).values([
    {
      title: "Right-size 14 under-utilized EC2 m5.2xlarge nodes",
      category: "rightsizing",
      provider: "aws",
      service: "EC2",
      monthlySavingsUsd: "2314.00",
      effort: "low",
      status: "open",
      detail:
        "14 instances average 9% CPU over 30 days. Downsize to m5.large or move to Graviton (m7g) for ~62% unit saving.",
    },
    {
      title: "Purchase 1-year Compute Savings Plans for baseline EKS load",
      category: "commitment",
      provider: "aws",
      service: "EKS",
      monthlySavingsUsd: "1876.00",
      effort: "low",
      status: "open",
      detail:
        "Steady-state EKS compute is 78% on-demand. A $4.10/hr 1y no-upfront commitment covers the floor at ~28% discount.",
    },
    {
      title: "Delete 6 idle Azure VMs stopped >21 days (still billing disks)",
      category: "idle",
      provider: "azure",
      service: "Virtual Machines",
      monthlySavingsUsd: "642.00",
      effort: "low",
      status: "open",
      detail:
        "6 dev VMs deallocated but premium SSDs attached. Snapshot + delete disks; keep snapshots for 30d restore window.",
    },
    {
      title: "Move S3 ml-artifacts to Intelligent-Tiering + lifecycle to Glacier",
      category: "storage",
      provider: "aws",
      service: "S3",
      monthlySavingsUsd: "512.00",
      effort: "low",
      status: "open",
      detail:
        "38 TB with <2% retrieval rate sits in Standard tier. IT archival tier cuts blended storage cost ~68%.",
    },
    {
      title: "Schedule BigQuery slots + enforce partition filters in dbt",
      category: "rightsizing",
      provider: "gcp",
      service: "BigQuery",
      monthlySavingsUsd: "1280.00",
      effort: "medium",
      status: "open",
      detail:
        "Ad-hoc queries scanned 96 TB last month. Commit 100 slot-hours + dbt pre-hook requiring partition filter.",
    },
    {
      title: "Re-home GKE dev workloads to spot node pool",
      category: "commitment",
      provider: "gcp",
      service: "GKE",
      monthlySavingsUsd: "418.00",
      effort: "medium",
      status: "open",
      detail:
        "Dev pool tolerates preemption. Spot nodes at ~70% discount; add PodDisruptionBudget + retry-safe jobs first.",
    },
    {
      title: "Compress CloudFront responses & raise cache hit ratio to 92%",
      category: "network",
      provider: "aws",
      service: "CloudFront",
      monthlySavingsUsd: "236.00",
      effort: "medium",
      status: "open",
      detail:
        "Hit ratio 84% → 92% removes ~1.9 TB origin egress. Enable brotli, normalize cache keys, extend static TTL.",
    },
  ]);

  await db.insert(resources).values([
    { name: "eks-prod-payments-ng", provider: "aws", service: "EKS", environment: "prod", region: "us-east-1", monthlyCostUsd: "4212.00", cpuUtilizationPct: 61, state: "running" },
    { name: "ec2-prod-api-fleet (asg)", provider: "aws", service: "EC2", environment: "prod", region: "us-east-1", monthlyCostUsd: "3874.00", cpuUtilizationPct: 44, state: "running" },
    { name: "gce-ml-training-l4x2", provider: "gcp", service: "Compute Engine", environment: "prod", region: "us-central1", monthlyCostUsd: "3106.00", cpuUtilizationPct: 83, state: "running" },
    { name: "rds-prod-orders (db.r6g.xl)", provider: "aws", service: "RDS", environment: "prod", region: "us-east-1", monthlyCostUsd: "2890.00", cpuUtilizationPct: 37, state: "running" },
    { name: "bq-prod-analytics", provider: "gcp", service: "BigQuery", environment: "prod", region: "us-central1", monthlyCostUsd: "2488.00", cpuUtilizationPct: 0, state: "running" },
    { name: "azvm-legacy-reporting-01..06", provider: "azure", service: "Virtual Machines", environment: "dev", region: "eastus", monthlyCostUsd: "1964.00", cpuUtilizationPct: 4, state: "idle" },
    { name: "aks-prod-core", provider: "azure", service: "AKS", environment: "prod", region: "eastus", monthlyCostUsd: "1732.00", cpuUtilizationPct: 52, state: "running" },
    { name: "azsql-prod-crm", provider: "azure", service: "Azure SQL", environment: "prod", region: "eastus", monthlyCostUsd: "1520.00", cpuUtilizationPct: 29, state: "running" },
    { name: "s3-ml-artifacts", provider: "aws", service: "S3", environment: "prod", region: "us-east-1", monthlyCostUsd: "1408.00", cpuUtilizationPct: 0, state: "running" },
    { name: "gke-dev-experiments", provider: "gcp", service: "GKE", environment: "dev", region: "us-central1", monthlyCostUsd: "1216.00", cpuUtilizationPct: 18, state: "running" },
    { name: "cf-prod-cdn", provider: "aws", service: "CloudFront", environment: "prod", region: "global", monthlyCostUsd: "1104.00", cpuUtilizationPct: 0, state: "running" },
    { name: "lambda-payment-webhook", provider: "aws", service: "Lambda", environment: "prod", region: "us-east-1", monthlyCostUsd: "812.00", cpuUtilizationPct: 0, state: "running" },
    { name: "ec2-staging-batch-01..04", provider: "aws", service: "EC2", environment: "staging", region: "us-east-1", monthlyCostUsd: "694.00", cpuUtilizationPct: 7, state: "idle" },
    { name: "ec2-dev-sandbox-01..09", provider: "aws", service: "EC2", environment: "dev", region: "us-east-1", monthlyCostUsd: "588.00", cpuUtilizationPct: 3, state: "idle" },
    { name: "rds-staging-orders", provider: "aws", service: "RDS", environment: "staging", region: "us-east-1", monthlyCostUsd: "512.00", cpuUtilizationPct: 6, state: "idle" },
  ]);

  console.log("Seed complete.");
  process.exit(0);
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
