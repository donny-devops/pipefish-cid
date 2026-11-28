import { cn } from "@/lib/utils";
import { fmtDayFull, fmtUsd, fmtUsd2 } from "@/lib/format";
import { trpc } from "@/providers/trpc";
import {
  EmptyState,
  ErrorState,
  Panel,
  PanelHeader,
  PanelSkeleton,
  ProviderChip,
} from "./bits";
import type { anomalies } from "@db/schema";

type Anomaly = typeof anomalies.$inferSelect;

const SEV_STYLE = {
  critical: "border-l-crit text-crit",
  warning: "border-l-warn text-warn",
  info: "border-l-info text-info",
} as const;

const STATUS_STYLE: Record<Anomaly["status"], string> = {
  open: "border-crit/50 bg-crit/10 text-crit",
  acknowledged: "border-warn/50 bg-warn/10 text-warn",
  resolved: "border-ok/50 bg-ok/10 text-ok",
};

export function AnomalyFeed() {
  const utils = trpc.useUtils();
  const query = trpc.anomalies.list.useQuery();
  const setStatus = trpc.anomalies.setStatus.useMutation({
    onSuccess: () => {
      void utils.anomalies.list.invalidate();
      void utils.metrics.summary.invalidate();
    },
  });

  const items = query.data;

  return (
    <Panel id="anomalies" className="min-h-[300px]">
      <PanelHeader
        title="Anomaly feed"
        hint="rule-based detector · >80% over 14-day baseline"
        right={
          items ? (
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
              {items.filter((a) => a.status === "open").length} open
            </span>
          ) : undefined
        }
      />
      {query.isLoading ? (
        <PanelSkeleton rows={5} />
      ) : query.isError ? (
        <ErrorState message={query.error.message} onRetry={() => query.refetch()} />
      ) : !items || items.length === 0 ? (
        <EmptyState
          title="no anomalies detected"
          hint="Detector runs against the trailing 14-day baseline per service. Spikes above +80% land here."
        />
      ) : (
        <ul className="flex max-h-[520px] flex-col overflow-y-auto">
          {items.map((a) => (
            <li
              key={a.id}
              className={cn(
                "border-b border-l-[3px] border-border p-4 last:border-b-0",
                SEV_STYLE[a.severity].split(" ")[0],
              )}
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <span
                  className={cn(
                    "border px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.14em]",
                    STATUS_STYLE[a.status],
                  )}
                >
                  {a.status}
                </span>
                <ProviderChip provider={a.provider} />
                <span className="font-mono text-xs font-medium text-foreground">
                  {a.service}
                </span>
                <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
                  {a.environment}
                </span>
                <span className="ml-auto font-mono text-[10px] text-muted-foreground">
                  {fmtDayFull(a.day)}
                </span>
              </div>

              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                {a.summary}
              </p>

              <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] tnum">
                <span className="text-muted-foreground">
                  expected <span className="text-foreground/80">{fmtUsd(Number(a.expectedUsd))}</span>
                </span>
                <span className="text-muted-foreground">
                  actual <span className="text-crit">{fmtUsd(Number(a.actualUsd))}</span>
                </span>
                <span className={cn("font-semibold", SEV_STYLE[a.severity].split(" ")[1])}>
                  +{Number(a.deltaPct).toFixed(0)}%
                </span>
                <span className="text-muted-foreground">
                  excess <span className="text-foreground/80">{fmtUsd2(Number(a.actualUsd) - Number(a.expectedUsd))}</span>/day
                </span>
              </div>

              {a.status !== "resolved" && (
                <div className="mt-3 flex gap-2">
                  {a.status === "open" && (
                    <button
                      type="button"
                      disabled={setStatus.isPending}
                      onClick={() => setStatus.mutate({ id: a.id, status: "acknowledged" })}
                      className="min-h-[36px] cursor-pointer border border-warn/50 px-3 font-mono text-[10px] uppercase tracking-[0.1em] text-warn transition-colors duration-150 hover:bg-warn/10 active:bg-warn/20 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      acknowledge
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={setStatus.isPending}
                    onClick={() => setStatus.mutate({ id: a.id, status: "resolved" })}
                    className="min-h-[36px] cursor-pointer border border-ok/50 px-3 font-mono text-[10px] uppercase tracking-[0.1em] text-ok transition-colors duration-150 hover:bg-ok/10 active:bg-ok/20 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    resolve
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
