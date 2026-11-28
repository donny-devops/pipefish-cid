import { useCallback, useMemo, useState } from "react";
import type { CostFilter } from "@contracts/types";
import { trpc } from "@/providers/trpc";
import { TopBar, type RangeDays } from "@/components/TopBar";
import { Ticker } from "@/components/Ticker";
import { FilterBar } from "@/components/FilterBar";
import { KpiStrip } from "@/components/KpiStrip";
import { TrendPanel } from "@/components/TrendPanel";
import { BreakdownPanel } from "@/components/BreakdownPanel";
import { AnomalyFeed } from "@/components/AnomalyFeed";
import { SavingsPanel } from "@/components/SavingsPanel";
import { ResourcesTable } from "@/components/ResourcesTable";
import { ServiceDrawer } from "@/components/ServiceDrawer";
import { fmtDay } from "@/lib/format";

export default function Dashboard() {
  const [days, setDays] = useState<RangeDays>(30);
  const [dims, setDims] = useState({
    environment: "all",
    provider: "all",
    team: "all",
  } as Omit<CostFilter, "days">);
  const [service, setService] = useState<string | null>(null);

  const filter: CostFilter = useMemo(
    () => ({ days, ...dims }),
    [days, dims],
  );

  const utils = trpc.useUtils();
  const summaryQuery = trpc.metrics.summary.useQuery(filter);
  const anomalyQuery = trpc.anomalies.list.useQuery();

  const exportCsv = useCallback(async () => {
    const trend = await utils.metrics.dailyTrend.fetch(filter);
    const services = [...trend.topServices, "Other"];
    const header = ["day", "total_usd", ...services.map((s) => `${s}_usd`)];
    const lines = trend.points.map((p) =>
      [
        p.day,
        String(p.total),
        ...services.map((s) => String(p[s] ?? 0)),
      ].join(","),
    );
    const csv = [header.join(","), ...lines].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pipefish-cid-spend-${days}d-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }, [utils, filter, days]);

  const lastDay = summaryQuery.data
    ? fmtDay(new Date().toISOString().slice(0, 10))
    : null;

  return (
    <div className="scanlines depth-bg min-h-dvh">
      <TopBar
        days={days}
        onDays={setDays}
        openAnomalies={summaryQuery.data?.openAnomalies ?? 0}
        onExport={() => void exportCsv()}
      />
      {anomalyQuery.data && anomalyQuery.data.some((a) => a.status === "open") && (
        <Ticker items={anomalyQuery.data.filter((a) => a.status === "open")} />
      )}

      <main className="mx-auto flex max-w-[1600px] flex-col gap-3 px-3 py-4 sm:px-4">
        {/* console masthead */}
        <div id="overview" className="flex flex-wrap items-end justify-between gap-2 scroll-mt-16">
          <div>
            <h1 className="font-mono text-lg font-semibold tracking-[0.2em] text-foreground sm:text-xl">
              COST INTELLIGENCE DASHBOARD
            </h1>
            <p className="mt-0.5 font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
              pipefish labs ·{" "}
              <span className="text-pulse">finops node 23</span> · multi-cloud
              spend telemetry · aws / azure / gcp
            </p>
          </div>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
            window {days}d · through {lastDay ?? "…"}
          </p>
        </div>

        <FilterBar filter={filter} onChange={(f) => setDims({
          environment: f.environment,
          provider: f.provider,
          team: f.team,
        })} />

        <KpiStrip summary={summaryQuery.data} loading={summaryQuery.isLoading} />

        <div className="grid grid-cols-1 gap-3 xl:grid-cols-5">
          <div className="xl:col-span-3 [&>section]:h-full">
            <TrendPanel filter={filter} onSelectService={setService} />
          </div>
          <div className="xl:col-span-2 [&>section]:h-full">
            <BreakdownPanel filter={filter} onSelectService={setService} />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          <AnomalyFeed />
          <SavingsPanel />
        </div>

        <ResourcesTable filter={filter} />

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4 pb-2">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            PIPEFISH CID v1.0 · demo dataset · 120d synthetic billing telemetry
          </p>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
            detector: 14d baseline · +80% threshold
          </p>
        </footer>
      </main>

      <ServiceDrawer
        service={service}
        filter={filter}
        onClose={() => setService(null)}
      />
    </div>
  );
}
