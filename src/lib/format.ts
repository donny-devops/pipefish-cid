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

/** Deterministic series colors — PipeFish cyan→magenta arc (hsl 187°→317°).
 * Every categorical color lives on the spectrum between the two brand poles:
 * cyan #22d3ee → azure → indigo → violet → magenta #f055c3. */
export const SERVICE_COLORS: Record<string, string> = {
  EC2: "#22d3ee", // brand cyan (187°)
  EKS: "#38bdf8", // sky (199°)
  RDS: "#60a5fa", // blue (217°)
  S3: "#818cf8", // indigo (232°)
  Lambda: "#a78bfa", // violet (258°)
  CloudFront: "#c084fc", // purple (270°)
  "Virtual Machines": "#d946ef", // fuchsia (292°)
  "Azure SQL": "#e879f9", // orchid (302°)
  AKS: "#f055c3", // PipeFish magenta (317°)
  "Compute Engine": "#f472b6", // pink (330°)
  BigQuery: "#38e8f8", // bright cyan (183°)
  GKE: "#7dd3fc", // light sky (202°)
  Other: "#64748b", // neutral slate — intentionally off-spectrum
};

export const PROVIDER_META: Record<
  string,
  { label: string; color: string }
> = {
  aws: { label: "AWS", color: "#22d3ee" }, // cyan
  azure: { label: "Azure", color: "#a78bfa" }, // violet
  gcp: { label: "GCP", color: "#f055c3" }, // magenta
};

export const ENV_ORDER = ["prod", "staging", "dev"] as const;

export const ENV_COLORS: Record<string, string> = {
  prod: "#22d3ee", // cyan — production is the live signal
  staging: "#a78bfa", // violet
  dev: "#f055c3", // magenta
};

export type Severity = "critical" | "warning" | "info";
export const SEVERITY_ORDER: Severity[] = ["critical", "warning", "info"];
