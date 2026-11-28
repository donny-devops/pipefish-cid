import { useEffect } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ENV_COLORS, SERVICE_COLORS, fmtDay, fmtUsd } from "@/lib/format";
import type { CostFilter } from "@contracts/types";
import { trpc } from "@/providers/trpc";
import { DeltaBadge, EmptyState, PanelSkeleton, ProviderChip } from "./bits";

/** Slide-over drill-down for a single service. Closable via X, Esc or backdrop. */
export function ServiceDrawer({
  service,
  filter,
  onClose,
}: {
  service: string | null;
  filter: CostFilter;
  onClose: () => void;
}) {
  const open = service !== null;
  const query = trpc.metrics.serviceDetail.useQuery(
    { filter, service: service ?? "" },
    { enabled: open },
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;

  const d = query.data;

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={`${service} detail`}>
      <button
        type="button"
        aria-label="Close detail panel"
        onClick={onClose}
        className="absolute inset-0 cursor-pointer bg-background/70 backdrop-blur-sm"
      />
      <aside className="absolute inset-y-0 right-0 flex w-full max-w-[560px] flex-col border-l border-border bg-panel shadow-2xl">
        <header className="flex min-h-[56px] items-center gap-3 border-b border-border px-4">
          <span
            className="inline-block h-[10px] w-[10px]"
            style={{ background: SERVICE_COLORS[service!] ?? SERVICE_COLORS.Other }}
          />
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-mono text-sm font-semibold tracking-[0.08em] text-foreground">
              {service}
            </h2>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
              service drill-down · {filter.days}d window
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center border border-border text-muted-foreground transition-colors duration-150 hover:border-live/50 hover:text-live"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-4">
          {query.isLoading ? (
            <PanelSkeleton rows={8} height={20} />
          ) : query.isError || !d ? (
            <EmptyState
              title="telemetry unavailable"
              hint={query.error?.message ?? "No data returned for this service."}
              action={
                <button
                  type="button"
                  onClick={() => query.refetch()}
                  className="min-h-[44px] cursor-pointer border border-live/50 px-4 font-mono text-xs uppercase tracking-[0.12em] text-live hover:bg-live/10"
                >
                  retry
                </button>
              }
            />
          ) : (
            <div className="flex flex-col gap-5">
              {/* headline numbers */}
              <div className="grid grid-cols-2 gap-3">
                <div className="panel p-3">
                  <p className="label-caps">window spend</p>
                  <p className="mt-1 font-mono text-xl font-semibold tnum">{fmtUsd(d.current)}</p>
                </div>
                <div className="panel p-3">
                  <p className="label-caps">vs prior</p>
                  <p className="mt-1 flex items-center gap-2 font-mono text-xl font-semibold tnum">
                    <DeltaBadge pct={d.deltaPct} />
                  </p>
                </div>
              </div>

              {/* trend */}
              <div>
                <p className="label-caps mb-2">daily burn</p>
                <div className="panel p-2">
                  <ResponsiveContainer width="100%" height={180}>
                    <AreaChart data={d.daily} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                      <CartesianGrid stroke="hsl(var(--chart-grid))" strokeDasharray="2 4" vertical={false} />
                      <XAxis
                        dataKey="day"
                        tickFormatter={fmtDay}
                        tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10, fontFamily: "JetBrains Mono" }}
                        tickLine={false}
                        axisLine={{ stroke: "hsl(var(--border))" }}
                        minTickGap={30}
                      />
                      <YAxis
                        tickFormatter={(v: number) => fmtUsd(v, { compact: true })}
                        tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10, fontFamily: "JetBrains Mono" }}
                        tickLine={false}
                        axisLine={false}
                        width={48}
                      />
                      <Tooltip
                        content={({ active, payload, label }) =>
                          active && payload?.length ? (
                            <div className="border border-border bg-popover px-3 py-2 font-mono text-xs tnum shadow-lg">
                              <p className="text-muted-foreground">{label ? fmtDay(label) : ""}</p>
                              <p className="text-foreground">{fmtUsd(Number(payload[0].value))}</p>
                            </div>
                          ) : null
                        }
                      />
                      <Area
                        type="monotone"
                        dataKey="total"
                        stroke={SERVICE_COLORS[service!] ?? SERVICE_COLORS.Other}
                        fill={SERVICE_COLORS[service!] ?? SERVICE_COLORS.Other}
                        fillOpacity={0.25}
                        strokeWidth={1.6}
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* env split */}
              <div>
                <p className="label-caps mb-2">environment split</p>
                <div className="panel divide-y divide-border">
                  {d.envSplit.map((e) => {
                    const pct = d.current > 0 ? (e.total / d.current) * 100 : 0;
                    return (
                      <div key={e.key} className="flex items-center gap-3 px-3 py-2.5">
                        <span
                          className="inline-block h-[8px] w-[8px]"
                          style={{ background: ENV_COLORS[e.key] ?? "#64748b" }}
                        />
                        <span className="w-[70px] font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">
                          {e.key}
                        </span>
                        <span className="relative h-[10px] flex-1 bg-panel-2">
                          <span
                            className="absolute inset-y-0 left-0"
                            style={{ width: `${pct}%`, background: ENV_COLORS[e.key] ?? "#64748b", opacity: 0.8 }}
                          />
                        </span>
                        <span className="w-[70px] text-right font-mono text-[11px] tnum">{fmtUsd(e.total)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* resources */}
              {d.resources.length > 0 && (
                <div>
                  <p className="label-caps mb-2">top resources</p>
                  <div className="panel divide-y divide-border">
                    {d.resources.map((r) => (
                      <div key={r.id} className="flex items-center gap-3 px-3 py-2.5">
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-mono text-xs text-foreground">{r.name}</p>
                          <p className="font-mono text-[10px] text-muted-foreground">
                            <ProviderChip provider={r.provider} /> · {r.environment} · cpu {r.cpuUtilizationPct}%
                          </p>
                        </div>
                        <span className="font-mono text-xs tnum text-foreground">
                          {fmtUsd(Number(r.monthlyCostUsd))}/mo
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* related anomalies */}
              {d.anomalies.length > 0 && (
                <div>
                  <p className="label-caps mb-2">linked anomalies</p>
                  <div className="flex flex-col gap-2">
                    {d.anomalies.map((a) => (
                      <div key={a.id} className="border border-l-[3px] border-border border-l-crit p-3">
                        <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
                          <span>{fmtDay(a.day)}</span>
                          <span className="text-crit tnum">+{Number(a.deltaPct).toFixed(0)}%</span>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{a.summary}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
