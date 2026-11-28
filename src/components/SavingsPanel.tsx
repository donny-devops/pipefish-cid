import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { fmtUsd } from "@/lib/format";
import { trpc } from "@/providers/trpc";
import {
  EmptyState,
  ErrorState,
  Panel,
  PanelHeader,
  PanelSkeleton,
  ProviderChip,
} from "./bits";
import type { recommendations } from "@db/schema";

type Rec = typeof recommendations.$inferSelect;

const CATEGORY_LABEL: Record<Rec["category"], string> = {
  rightsizing: "rightsize",
  idle: "idle",
  commitment: "commit",
  storage: "storage",
  network: "network",
};

const STATUS_STYLE: Record<Rec["status"], string> = {
  open: "border-info/50 bg-info/10 text-info",
  in_progress: "border-warn/50 bg-warn/10 text-warn",
  applied: "border-ok/50 bg-ok/10 text-ok",
  dismissed: "border-border bg-panel-2 text-muted-foreground",
};

const FILTERS = ["active", "all", "applied", "dismissed"] as const;
type StatusFilter = (typeof FILTERS)[number];

export function SavingsPanel() {
  const utils = trpc.useUtils();
  const query = trpc.recommendations.list.useQuery();
  const setStatus = trpc.recommendations.setStatus.useMutation({
    onSuccess: () => {
      void utils.recommendations.list.invalidate();
      void utils.metrics.summary.invalidate();
    },
  });
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("active");

  const items = query.data;
  const visible = useMemo(() => {
    if (!items) return [];
    switch (statusFilter) {
      case "active":
        return items.filter((r) => r.status === "open" || r.status === "in_progress");
      case "applied":
        return items.filter((r) => r.status === "applied");
      case "dismissed":
        return items.filter((r) => r.status === "dismissed");
      default:
        return items;
    }
  }, [items, statusFilter]);

  const pipeline = useMemo(
    () =>
      (items ?? [])
        .filter((r) => r.status === "open" || r.status === "in_progress")
        .reduce((a, r) => a + Number(r.monthlySavingsUsd), 0),
    [items],
  );

  return (
    <Panel id="savings" className="min-h-[300px]">
      <PanelHeader
        title="Savings pipeline"
        hint={`${fmtUsd(pipeline)}/mo identified · actions persist to the ledger`}
        right={
          <div role="group" aria-label="Recommendation status filter" className="flex border border-border">
            {FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setStatusFilter(f)}
                aria-pressed={statusFilter === f}
                className={cn(
                  "min-h-[32px] cursor-pointer px-2 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors duration-150",
                  statusFilter === f
                    ? "bg-live/15 text-live"
                    : "text-muted-foreground hover:bg-panel-2 hover:text-foreground",
                )}
              >
                {f.replace("_", " ")}
              </button>
            ))}
          </div>
        }
      />
      {query.isLoading ? (
        <PanelSkeleton rows={6} />
      ) : query.isError ? (
        <ErrorState message={query.error.message} onRetry={() => query.refetch()} />
      ) : visible.length === 0 ? (
        <EmptyState
          title={statusFilter === "active" ? "pipeline clear" : "nothing here"}
          hint={
            statusFilter === "active"
              ? "Every identified saving has been applied or dismissed."
              : "Switch the filter to see other states."
          }
        />
      ) : (
        <ul className="flex max-h-[520px] flex-col divide-y divide-border overflow-y-auto">
          {visible.map((r) => (
            <li key={r.id} className="p-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  {CATEGORY_LABEL[r.category]}
                </span>
                <ProviderChip provider={r.provider} />
                <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
                  {r.service}
                </span>
                <span
                  className={cn(
                    "ml-auto border px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.14em]",
                    STATUS_STYLE[r.status],
                  )}
                >
                  {r.status.replace("_", " ")}
                </span>
              </div>

              <p className="mt-2 text-[13px] font-medium leading-snug text-foreground">
                {r.title}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{r.detail}</p>

              <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2">
                <span className="font-mono text-sm font-semibold tnum text-ok">
                  {fmtUsd(Number(r.monthlySavingsUsd))}
                  <span className="text-[10px] font-normal text-muted-foreground">/mo</span>
                </span>
                <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
                  effort: {r.effort}
                </span>

                <div className="ml-auto flex gap-2">
                  {r.status === "open" && (
                    <ActionBtn
                      label="start"
                      tone="warn"
                      disabled={setStatus.isPending}
                      onClick={() => setStatus.mutate({ id: r.id, status: "in_progress" })}
                    />
                  )}
                  {(r.status === "open" || r.status === "in_progress") && (
                    <ActionBtn
                      label="mark applied"
                      tone="ok"
                      disabled={setStatus.isPending}
                      onClick={() => setStatus.mutate({ id: r.id, status: "applied" })}
                    />
                  )}
                  {r.status === "open" && (
                    <ActionBtn
                      label="dismiss"
                      tone="mute"
                      disabled={setStatus.isPending}
                      onClick={() => setStatus.mutate({ id: r.id, status: "dismissed" })}
                    />
                  )}
                  {(r.status === "applied" || r.status === "dismissed") && (
                    <ActionBtn
                      label="reopen"
                      tone="info"
                      disabled={setStatus.isPending}
                      onClick={() => setStatus.mutate({ id: r.id, status: "open" })}
                    />
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function ActionBtn({
  label,
  tone,
  onClick,
  disabled,
}: {
  label: string;
  tone: "ok" | "warn" | "mute" | "info";
  onClick: () => void;
  disabled: boolean;
}) {
  const styles = {
    ok: "border-ok/50 text-ok hover:bg-ok/10 active:bg-ok/20",
    warn: "border-warn/50 text-warn hover:bg-warn/10 active:bg-warn/20",
    mute: "border-border text-muted-foreground hover:bg-panel-2 hover:text-foreground",
    info: "border-info/50 text-info hover:bg-info/10 active:bg-info/20",
  }[tone];
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "min-h-[36px] cursor-pointer border px-3 font-mono text-[10px] uppercase tracking-[0.1em] transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50",
        styles,
      )}
    >
      {label}
    </button>
  );
}
