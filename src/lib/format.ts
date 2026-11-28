/** Formatting + shared chart constants for PipeFish CID. */

export const fmtUsd = (v: number, opts?: { compact?: boolean }) => {
  if (opts?.compact && Math.abs(v) >= 1000) {
    return (
      "$" +
      new Intl.NumberFormat("en-US", {
        notation: "compact",
        maximumFractionDigits: 1,
      }).format(v)
    );
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(v);
};

export const fmtUsd2 = (v: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(v);

export const fmtDelta = (pct: number | null) =>
  pct === null ? "—" : `${pct > 0 ? "+" : ""}${pct.toFixed(1)}%`;

export const fmtDay = (iso: string) => {
  const d = new Date(iso + "T00:00:00Z");
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
};

export const fmtDayFull = (iso: string) => {
  const d = new Date(iso + "T00:00:00Z");
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
};

/** Deterministic series colors — keyed by service name. PipeFish cyan/magenta system. */
export const SERVICE_COLORS: Record<string, string> = {
  EC2: "#22d3ee",
  EKS: "#67e8f9",
  RDS: "#a78bfa",
  S3: "#34d399",
  Lambda: "#fbbf24",
  CloudFront: "#fb923c",
  "Virtual Machines": "#f472b6",
  "Azure SQL": "#818cf8",
  AKS: "#2dd4bf",
  "Compute Engine": "#f055c3",
  BigQuery: "#facc15",
  GKE: "#a3e635",
  Other: "#64748b",
};

export const PROVIDER_META: Record<
  string,
  { label: string; color: string }
> = {
  aws: { label: "AWS", color: "#fb923c" },
  azure: { label: "Azure", color: "#22d3ee" },
  gcp: { label: "GCP", color: "#f055c3" },
};

export const ENV_ORDER = ["prod", "staging", "dev"] as const;

export const ENV_COLORS: Record<string, string> = {
  prod: "#22d3ee",
  staging: "#fbbf24",
  dev: "#a78bfa",
};

export type Severity = "critical" | "warning" | "info";
export const SEVERITY_ORDER: Severity[] = ["critical", "warning", "info"];
