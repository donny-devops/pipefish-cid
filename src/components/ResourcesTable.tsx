import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { fmtUsd } from "@/lib/format";
import type { CostFilter } from "@contracts/types";
import { trpc } from "@/providers/trpc";
import {
  EmptyState,
  ErrorState,
  Panel,
  PanelHeader,
  PanelSkeleton,
  ProviderChip,
} from "./bits";
import type { resources } from "@db/schema";

type Resource = typeof resources.$inferSelect;

type SortKey = "name" | "monthlyCostUsd" | "cpuUtilizationPct";

export function ResourcesTable({ filter }: { filter: CostFilter }) {
  const query = trpc.metrics.topResources.useQuery(filter);
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("monthlyCostUsd");
  const [sortAsc, setSortAsc] = useState(false);

  const rows = useMemo(() => {
    let data: Resource[] = query.data ?? [];
    const q = search.trim().toLowerCase();
    if (q) {
      data = data.filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          r.service.toLowerCase().includes(q) ||
          r.provider.includes(q),
      );
    }
    return [...data].sort((a, b) => {
      const numeric = sortKey !== "name";
      const av = numeric ? Number(a[sortKey]) : String(a[sortKey]);
      const bv = numeric ? Number(b[sortKey]) : String(b[sortKey]);
      const cmp =
        typeof av === "number" && typeof bv === "number"
          ? av - bv
          : String(av).localeCompare(String(bv));
      return sortAsc ? cmp : -cmp;
    });
  }, [query.data, search, sortKey, sortAsc]);

  const headerBtn = (key: SortKey, label: string, align: "left" | "right" = "left") => (
    <button
      type="button"
      onClick={() => {
        if (sortKey === key) setSortAsc((v) => !v);
        else {
          setSortKey(key);
          setSortAsc(false);
        }
      }}
      className={cn(
        "inline-flex min-h-[36px] cursor-pointer items-center gap-1 font-mono text-[10px] uppercase tracking-[0.12em] transition-colors duration-150 hover:text-live",
        align === "right" && "ml-auto",
        sortKey === key ? "text-live" : "text-muted-foreground",
      )}
      aria-sort={sortKey === key ? (sortAsc ? "ascending" : "descending") : undefined}
    >
      {label}
      <span aria-hidden className="text-[8px]">
        {sortKey === key ? (sortAsc ? "▲" : "▼") : "◆"}
      </span>
    </button>
  );

  return (
    <Panel id="resources" className="min-h-[300px]">
      <PanelHeader
        title="Top cost drivers"
        hint="fleet inventory · monthly run-cost + utilization signal"
        right={
          <label className="flex items-center gap-2">
            <span className="label-caps hidden sm:inline">Filter</span>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="name / service…"
              className="min-h-[36px] w-[140px] border border-border bg-background px-2 font-mono text-[11px] text-foreground placeholder:text-muted-foreground/50 focus:border-live/60 focus:outline-none sm:w-[180px]"
            />
          </label>
        }
      />
      {query.isLoading ? (
        <PanelSkeleton rows={8} />
      ) : query.isError ? (
        <ErrorState message={query.error.message} onRetry={() => query.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState
          title="no resources"
          hint={search ? `Nothing matches “${search}”.` : "Inventory is empty for these filters."}
          action={
            search ? (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="min-h-[44px] cursor-pointer border border-live/50 px-4 font-mono text-xs uppercase tracking-[0.12em] text-live hover:bg-live/10"
              >
                clear filter
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left">
            <thead>
              <tr className="border-b border-border">
                <th className="px-4 py-1">{headerBtn("name", "Resource")}</th>
                <th className="px-2 py-1"><span className="label-caps">Provider</span></th>
                <th className="px-2 py-1"><span className="label-caps">Env</span></th>
                <th className="px-2 py-1 text-right">{headerBtn("monthlyCostUsd", "Cost/mo", "right")}</th>
                <th className="w-[180px] px-4 py-1">{headerBtn("cpuUtilizationPct", "CPU util")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.id}
                  className="border-b border-border/60 transition-colors duration-150 last:border-b-0 hover:bg-panel-2/60"
                >
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          "led shrink-0",
                          r.state === "running" && r.cpuUtilizationPct < 10
                            ? "led-warn"
                            : r.state === "running"
                              ? ""
                              : r.state === "idle"
                                ? "led-warn"
                                : "led-off",
                        )}
                      />
                      <div className="min-w-0">
                        <p className="truncate font-mono text-xs text-foreground">{r.name}</p>
                        <p className="font-mono text-[10px] text-muted-foreground">
                          {r.service} · {r.region}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-2 py-2.5">
                    <ProviderChip provider={r.provider} />
                  </td>
                  <td className="px-2 py-2.5">
                    <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
                      {r.environment}
                    </span>
                  </td>
                  <td className="px-2 py-2.5 text-right font-mono text-xs tnum text-foreground">
                    {fmtUsd(Number(r.monthlyCostUsd))}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <div className="h-[6px] w-full max-w-[120px] bg-panel-2">
                        <div
                          className={cn(
                            "h-full",
                            r.cpuUtilizationPct < 10
                              ? "bg-warn"
                              : r.cpuUtilizationPct > 75
                                ? "bg-live"
                                : "bg-ok",
                          )}
                          style={{ width: `${Math.max(r.cpuUtilizationPct, 2)}%` }}
                        />
                      </div>
                      <span
                        className={cn(
                          "font-mono text-[10px] tnum",
                          r.cpuUtilizationPct < 10 ? "text-warn" : "text-muted-foreground",
                        )}
                      >
                        {r.cpuUtilizationPct}%
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
