import { useMemo, useState } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { cn } from "@/lib/utils";
import { SERVICE_COLORS, fmtDay, fmtUsd } from "@/lib/format";
import { EmptyState, ErrorState, Panel, PanelHeader, PanelSkeleton } from "./bits";
import type { CostFilter, DailyPoint } from "@contracts/types";
import { trpc } from "@/providers/trpc";

export function TrendPanel({
  filter,
  onSelectService,
}: {
  filter: CostFilter;
  onSelectService: (service: string) => void;
}) {
  const query = trpc.metrics.dailyTrend.useQuery(filter);
  const [hidden, setHidden] = useState<Set<string>>(new Set());

  const data = query.data;
  const series = useMemo(
    () => (data ? [...data.topServices, "Other"] : []),
    [data],
  );

  const chartData = useMemo(() => {
    if (!data) return [];
    return data.points.map((p: DailyPoint, i: number) => ({
      ...p,
      prev: data.prevDaily[i] ?? null,
    }));
  }, [data]);

  const toggle = (s: string) =>
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(s)) next.delete(s);
      else next.add(s);
      return next;
    });

  return (
    <Panel className="min-h-[380px]">
      <PanelHeader
        title="Spend telemetry"
        hint={`daily burn · last ${filter.days} days vs prior window`}
        right={
          data ? (
            <span className="hidden font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground sm:inline">
              {data.points.length} samples
            </span>
          ) : undefined
        }
      />
      {query.isLoading ? (
        <PanelSkeleton rows={6} height={22} />
      ) : query.isError ? (
        <ErrorState message={query.error.message} onRetry={() => query.refetch()} />
      ) : !data || chartData.length === 0 ? (
        <EmptyState title="no telemetry" hint="No cost records in this window for the active filters." />
      ) : (
        <div className="flex flex-1 flex-col p-4">
          {/* interactive legend */}
          <div className="mb-3 flex flex-wrap gap-1.5">
            {series.map((s) => {
              const off = hidden.has(s);
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => toggle(s)}
                  aria-pressed={!off}
                  className={cn(
                    "flex min-h-[32px] cursor-pointer items-center gap-1.5 border px-2 font-mono text-[10px] uppercase tracking-[0.08em] transition-all duration-150",
                    off
                      ? "border-border text-muted-foreground/50 line-through"
                      : "border-border bg-panel-2 text-foreground hover:border-live/50",
                  )}
                >
                  <span
                    className="inline-block h-[8px] w-[8px]"
                    style={{ background: SERVICE_COLORS[s] ?? SERVICE_COLORS.Other }}
                  />
                  {s}
                </button>
              );
            })}
            <span className="ml-auto hidden items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-muted-foreground sm:flex">
              <span className="inline-block h-[2px] w-5 border-t-2 border-dashed border-muted-foreground" />
              prior window
            </span>
          </div>

          <div className="min-h-[280px] flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
                <CartesianGrid
                  stroke="hsl(var(--chart-grid))"
                  strokeDasharray="2 4"
                  vertical={false}
                />
                <XAxis
                  dataKey="day"
                  tickFormatter={fmtDay}
                  tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10, fontFamily: "JetBrains Mono" }}
                  tickLine={false}
                  axisLine={{ stroke: "hsl(var(--border))" }}
                  minTickGap={28}
                />
                <YAxis
                  tickFormatter={(v: number) => fmtUsd(v, { compact: true })}
                  tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10, fontFamily: "JetBrains Mono" }}
                  tickLine={false}
                  axisLine={false}
                  width={54}
                />
                <Tooltip
                  content={<TelemetryTooltip />}
                  cursor={{ stroke: "hsl(var(--live))", strokeOpacity: 0.35 }}
                />
                {series
                  .filter((s) => !hidden.has(s))
                  .map((s) => (
                    <Area
                      key={s}
                      type="monotone"
                      dataKey={s}
                      stackId="spend"
                      stroke={SERVICE_COLORS[s] ?? SERVICE_COLORS.Other}
                      fill={SERVICE_COLORS[s] ?? SERVICE_COLORS.Other}
                      fillOpacity={0.28}
                      strokeWidth={1.4}
                      isAnimationActive={false}
                    />
                  ))}
                <Line
                  type="monotone"
                  dataKey="prev"
                  name="prior window"
                  stroke="hsl(var(--muted-foreground))"
                  strokeDasharray="5 4"
                  strokeWidth={1.2}
                  dot={false}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          {/* quick drill */}
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-border pt-3">
            <span className="label-caps mr-1">Drill</span>
            {series
              .filter((s) => s !== "Other")
              .map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => onSelectService(s)}
                  className="min-h-[32px] cursor-pointer border border-border px-2 font-mono text-[10px] uppercase tracking-[0.08em] text-muted-foreground transition-colors duration-150 hover:border-live/50 hover:text-live active:bg-live/10"
                >
                  {s}
                </button>
              ))}
          </div>
        </div>
      )}
    </Panel>
  );
}

function TelemetryTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { name?: string; value?: number | string; color?: string }[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const rows = payload.filter((p) => typeof p.value === "number" && p.name !== "prev");
  const prev = payload.find((p) => p.name === "prev");
  const total = rows.reduce((a, p) => a + (Number(p.value) || 0), 0);
  return (
    <div className="min-w-[190px] border border-border bg-popover px-3 py-2 shadow-lg">
      <p className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
        {label ? fmtDay(label) : ""}
      </p>
      <p className="mb-1.5 flex justify-between gap-6 font-mono text-xs tnum text-foreground">
        <span>total</span>
        <span>{fmtUsd(total)}</span>
      </p>
      {prev && typeof prev.value === "number" && (
        <p className="mb-1.5 flex justify-between gap-6 font-mono text-[10px] tnum text-muted-foreground">
          <span>prior window</span>
          <span>{fmtUsd(prev.value)}</span>
        </p>
      )}
      <div className="border-t border-border pt-1.5">
        {rows
          .sort((a, b) => Number(b.value) - Number(a.value))
          .map((p) => (
            <p key={p.name} className="flex items-center justify-between gap-6 font-mono text-[10px] tnum">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <span className="inline-block h-[7px] w-[7px]" style={{ background: p.color }} />
                {p.name}
              </span>
              <span className="text-foreground/90">{fmtUsd(Number(p.value))}</span>
            </p>
          ))}
      </div>
    </div>
  );
}
