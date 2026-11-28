import { useMemo, useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { cn } from "@/lib/utils";
import {
  ENV_COLORS,
  PROVIDER_META,
  SERVICE_COLORS,
  fmtDelta,
  fmtUsd,
} from "@/lib/format";
import type { BreakdownRow, CostFilter } from "@contracts/types";
import { trpc } from "@/providers/trpc";
import { EmptyState, ErrorState, Panel, PanelHeader, PanelSkeleton } from "./bits";

type Dim = "service" | "team" | "provider" | "environment";

function useBreakdown(filter: CostFilter, dim: Dim) {
  const api = trpc.metrics;
  switch (dim) {
    case "service":
      return api.byService.useQuery(filter);
    case "team":
      return api.byTeam.useQuery(filter);
    case "provider":
      return api.byProvider.useQuery(filter);
    case "environment":
      return api.byEnvironment.useQuery(filter);
  }
}

const DIMS: { key: Dim; label: string }[] = [
  { key: "service", label: "Service" },
  { key: "team", label: "Team" },
  { key: "provider", label: "Provider" },
  { key: "environment", label: "Env" },
];

function colorFor(dim: Dim, key: string): string {
  if (dim === "service") return SERVICE_COLORS[key] ?? SERVICE_COLORS.Other;
  if (dim === "provider") return PROVIDER_META[key]?.color ?? "#64748b";
  if (dim === "environment") return ENV_COLORS[key] ?? "#64748b";
  // team — cyan→magenta arc, same family as SERVICE_COLORS
  const teamColors: Record<string, string> = {
    platform: "#22d3ee", // cyan
    data: "#60a5fa", // blue
    backend: "#a78bfa", // violet
    frontend: "#e879f9", // orchid
    ml: "#f055c3", // magenta
  };
  return teamColors[key] ?? "#64748b";
}

export function BreakdownPanel({
  filter,
  onSelectService,
}: {
  filter: CostFilter;
  onSelectService: (service: string) => void;
}) {
  const [dim, setDim] = useState<Dim>("service");
  const query = useBreakdown(filter, dim);
  const rows = query.data;

  const total = useMemo(
    () => (rows ?? []).reduce((a: number, r: BreakdownRow) => a + r.current, 0),
    [rows],
  );

  const donutRows = useMemo(() => {
    if (!rows) return [];
    const top = rows.slice(0, 7);
    const rest = rows.slice(7);
    const restTotal = rest.reduce((a, r) => a + r.current, 0);
    return restTotal > 0
      ? [...top, { key: "Other", current: restTotal, previous: 0, deltaPct: null, share: (restTotal / total) * 100 }]
      : top;
  }, [rows, total]);

  return (
    <Panel className="min-h-[380px]" id="breakdown">
      <PanelHeader
        title="Cost breakdown"
        hint="click a row to drill into a service"
        right={
          <div role="group" aria-label="Breakdown dimension" className="flex border border-border">
            {DIMS.map((d) => (
              <button
                key={d.key}
                type="button"
                onClick={() => setDim(d.key)}
                aria-pressed={dim === d.key}
                className={cn(
                  "min-h-[32px] cursor-pointer px-2 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors duration-150 sm:px-2.5",
                  dim === d.key
                    ? "bg-live/15 text-live"
                    : "text-muted-foreground hover:bg-panel-2 hover:text-foreground",
                )}
              >
                {d.label}
              </button>
            ))}
          </div>
        }
      />
      {query.isLoading ? (
        <PanelSkeleton rows={7} />
      ) : query.isError ? (
        <ErrorState message={query.error.message} onRetry={() => query.refetch()} />
      ) : !rows || rows.length === 0 ? (
        <EmptyState title="no spend" hint="Nothing billed in this window for the active filters." />
      ) : (
        <div className="grid flex-1 grid-cols-1 gap-0 md:grid-cols-[220px_1fr]">
          {/* donut */}
          <div className="relative border-b border-border md:border-b-0 md:border-r">
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie
                  data={donutRows}
                  dataKey="current"
                  nameKey="key"
                  innerRadius="62%"
                  outerRadius="88%"
                  strokeWidth={1}
                  stroke="hsl(var(--background))"
                  isAnimationActive={false}
                >
                  {donutRows.map((r) => (
                    <Cell
                      key={r.key}
                      fill={r.key === "Other" ? SERVICE_COLORS.Other : colorFor(dim, r.key)}
                    />
                  ))}
                </Pie>
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const p = payload[0];
                    return (
                      <div className="border border-border bg-popover px-3 py-2 font-mono text-xs tnum shadow-lg">
                        <span className="text-muted-foreground">{p.name}: </span>
                        <span className="text-foreground">{fmtUsd(Number(p.value))}</span>
                      </div>
                    );
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="label-caps" style={{ letterSpacing: "0.08em" }}>total</span>
              <span className="font-mono text-lg font-semibold tnum">{fmtUsd(total, { compact: true })}</span>
            </div>
          </div>

          {/* ranked bars */}
          <ul className="flex flex-col justify-center gap-1 p-3">
            {rows.slice(0, 8).map((r) => {
              const pct = total > 0 ? (r.current / total) * 100 : 0;
              const clickable = dim === "service";
              const inner = (
                <>
                  <span className="flex w-[130px] shrink-0 items-center gap-1.5 truncate font-mono text-[11px] text-foreground/90 sm:w-[150px]">
                    <span
                      className="inline-block h-[8px] w-[8px] shrink-0"
                      style={{ background: colorFor(dim, r.key) }}
                    />
                    <span className="truncate">{r.key}</span>
                  </span>
                  <span className="relative h-[14px] min-w-0 flex-1 bg-panel-2">
                    <span
                      className="absolute inset-y-0 left-0"
                      style={{
                        width: `${pct}%`,
                        background: colorFor(dim, r.key),
                        opacity: 0.75,
                      }}
                    />
                  </span>
                  <span className="w-[64px] shrink-0 text-right font-mono text-[11px] tnum text-foreground">
                    {fmtUsd(r.current, { compact: true })}
                  </span>
                  <span
                    className={cn(
                      "hidden w-[58px] shrink-0 text-right font-mono text-[10px] tnum sm:inline",
                      r.deltaPct === null
                        ? "text-muted-foreground/50"
                        : r.deltaPct > 0
                          ? "text-crit"
                          : "text-ok",
                    )}
                  >
                    {fmtDelta(r.deltaPct)}
                  </span>
                </>
              );
              return (
                <li key={r.key}>
                  {clickable ? (
                    <button
                      type="button"
                      onClick={() => onSelectService(r.key)}
                      className="flex min-h-[36px] w-full cursor-pointer items-center gap-2 px-1.5 text-left transition-colors duration-150 hover:bg-panel-2"
                      aria-label={`Drill into ${r.key}`}
                    >
                      {inner}
                    </button>
                  ) : (
                    <div className="flex min-h-[36px] items-center gap-2 px-1.5">{inner}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Panel>
  );
}
