import { cn } from "@/lib/utils";
import { fmtUsd, fmtUsd2 } from "@/lib/format";
import type { Summary } from "@contracts/types";
import { DeltaBadge, PanelSkeleton } from "./bits";

function Sparkline({
  data,
  good,
}: {
  data: number[];
  good: boolean;
}) {
  if (data.length < 2) return null;
  const w = 120;
  const h = 30;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const pts = data
    .map(
      (v, i) =>
        `${((i / (data.length - 1)) * w).toFixed(1)},${(
          h -
          2 -
          ((v - min) / span) * (h - 4)
        ).toFixed(1)}`,
    )
    .join(" ");
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="h-[30px] w-full"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <polyline
        points={pts}
        fill="none"
        stroke={good ? "hsl(var(--ok))" : "hsl(var(--live))"}
        strokeWidth="1.5"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

function Kpi({
  label,
  value,
  sub,
  right,
  children,
}: {
  label: string;
  value: string;
  sub?: React.ReactNode;
  right?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="panel flex min-w-0 flex-col gap-1.5 p-4">
      <div className="flex items-start justify-between gap-2">
        <span className="label-caps">{label}</span>
        {right}
      </div>
      <div className="font-mono text-[22px] font-semibold leading-none tnum text-foreground sm:text-2xl">
        {value}
      </div>
      {sub ? <div className="text-[11px] text-muted-foreground">{sub}</div> : null}
      {children}
    </div>
  );
}

export function KpiStrip({
  summary,
  loading,
}: {
  summary: Summary | undefined;
  loading: boolean;
}) {
  if (loading || !summary) {
    return (
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="panel">
            <PanelSkeleton rows={3} />
          </div>
        ))}
      </div>
    );
  }

  const over = summary.budgetUsedPct !== null && summary.budgetUsedPct > 100;
  const forecastDelta =
    summary.budgetTotal > 0
      ? ((summary.monthForecast - summary.budgetTotal) / summary.budgetTotal) * 100
      : null;

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      <Kpi
        label="Spend · range"
        value={fmtUsd(summary.currentTotal, { compact: true })}
        right={<DeltaBadge pct={summary.deltaPct} />}
        sub={<span className="font-mono tnum">{fmtUsd(summary.previousTotal, { compact: true })} prior window</span>}
      >
        <Sparkline data={summary.sparkline} good={(summary.deltaPct ?? 0) <= 0} />
      </Kpi>

      <Kpi
        label="Daily average"
        value={fmtUsd(summary.dailyAvg)}
        sub={<span className="font-mono">per day, current window</span>}
      />

      <Kpi
        label="Month to date"
        value={fmtUsd(summary.monthToDate, { compact: true })}
        right={
          summary.budgetUsedPct !== null ? (
            <span
              className={cn(
                "font-mono text-[11px] tnum",
                over ? "text-crit" : "text-ok",
              )}
            >
              {summary.budgetUsedPct.toFixed(0)}%
            </span>
          ) : undefined
        }
        sub={
          <span className="font-mono tnum">
            of {fmtUsd(summary.budgetTotal, { compact: true })} budget
          </span>
        }
      >
        {summary.budgetUsedPct !== null && (
          <div
            className="mt-1 h-[5px] w-full bg-panel-2"
            role="progressbar"
            aria-valuenow={Math.min(summary.budgetUsedPct, 100)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Budget consumed"
          >
            <div
              className={cn("h-full", over ? "bg-crit" : "bg-live")}
              style={{ width: `${Math.min(summary.budgetUsedPct, 100)}%` }}
            />
          </div>
        )}
      </Kpi>

      <Kpi
        label="Forecast · EOM"
        value={fmtUsd(summary.monthForecast, { compact: true })}
        right={<DeltaBadge pct={forecastDelta !== null ? Math.round(forecastDelta * 10) / 10 : null} />}
        sub={<span className="font-mono">run-rate projection</span>}
      />

      <Kpi
        label="Open anomalies"
        value={String(summary.openAnomalies)}
        right={
          <span className={summary.openAnomalies > 0 ? "led led-crit pulse" : "led"} />
        }
        sub={
          <a
            href="#anomalies"
            className="font-mono text-live underline-offset-2 hover:underline"
          >
            review feed →
          </a>
        }
      />

      <Kpi
        label="Savings pipeline"
        value={fmtUsd(summary.potentialMonthlySavings, { compact: true })}
        sub={
          <span className="font-mono tnum">
            {fmtUsd2(summary.realizedMonthlySavings)}/mo realized
          </span>
        }
      >
        <a
          href="#savings"
          className="mt-auto pt-1 font-mono text-[11px] text-live underline-offset-2 hover:underline"
        >
          {summary.potentialMonthlySavings > 0 ? "harvest →" : "all clear"}
        </a>
      </Kpi>
    </div>
  );
}
