import { Moon, RefreshCw, Sun } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useTheme } from "@/hooks/useTheme";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

const DAYS = 30;

function formatCents(cents: number, currency = "USD"): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
  }).format(cents / 100);
}

const SEVERITY_CLASSES: Record<string, string> = {
  low: "border-live/40 bg-live/10 text-live",
  medium: "border-yellow-500/40 bg-yellow-500/10 text-yellow-500",
  high: "border-orange-500/40 bg-orange-500/10 text-orange-500",
  critical: "border-crit/40 bg-crit/10 text-crit",
};

function Panel({
  title,
  children,
  className,
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "border border-border bg-card p-5 text-card-foreground",
        className,
      )}
    >
      <h2 className="mb-4 font-mono text-xs uppercase tracking-[0.18em] text-muted-foreground">
        {title}
      </h2>
      {children}
    </section>
  );
}

function QueryError({ retry }: { retry: () => void }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <p className="text-sm text-muted-foreground">
        Telemetry feed unavailable. Is the API reachable?
      </p>
      <button
        type="button"
        onClick={retry}
        className="flex min-h-[44px] cursor-pointer items-center gap-2 border border-border px-4 font-mono text-xs uppercase tracking-[0.14em] text-foreground transition-colors duration-150 hover:bg-accent"
      >
        <RefreshCw className="size-3.5" /> retry
      </button>
    </div>
  );
}

function SpendSummary() {
  const summary = trpc.costs.byProvider.useQuery({ days: DAYS });

  if (summary.isPending) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
    );
  }
  if (summary.isError) {
    return (
      <Panel title={`Spend · last ${DAYS}d`}>
        <QueryError retry={() => summary.refetch()} />
      </Panel>
    );
  }

  const { totalCents, providers } = summary.data;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Panel title={`Total · last ${DAYS}d`}>
        <p className="font-mono text-3xl text-foreground">
          {formatCents(totalCents)}
        </p>
      </Panel>
      {providers.slice(0, 3).map((p) => (
        <Panel key={p.provider} title={p.provider}>
          <p className="font-mono text-3xl text-foreground">
            {formatCents(p.totalCents)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {totalCents > 0
              ? `${Math.round((p.totalCents / totalCents) * 100)}% of spend`
              : "no spend"}
          </p>
        </Panel>
      ))}
    </div>
  );
}

function DailyChart() {
  const daily = trpc.costs.daily.useQuery({ days: DAYS });

  if (daily.isPending) return <Skeleton className="h-48" />;
  if (daily.isError) return <QueryError retry={() => daily.refetch()} />;

  const byDay = new Map<string, number>();
  for (const row of daily.data) {
    byDay.set(row.usageDate, (byDay.get(row.usageDate) ?? 0) + row.amountCents);
  }
  const days = [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b));
  if (days.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No cost telemetry in the last {DAYS} days.
      </p>
    );
  }
  const max = Math.max(...days.map(([, cents]) => cents), 1);

  return (
    <div className="flex h-48 items-end gap-1" role="img"
      aria-label={`Daily spend for the last ${days.length} days, peaking at ${formatCents(max)}`}
    >
      {days.map(([date, cents]) => (
        <div
          key={date}
          title={`${date} · ${formatCents(cents)}`}
          className="min-w-[6px] flex-1 bg-live/70 transition-colors duration-150 hover:bg-live"
          style={{ height: `${Math.max((cents / max) * 100, 2)}%` }}
        />
      ))}
    </div>
  );
}

function AnomalyFeed() {
  const utils = trpc.useUtils();
  const list = trpc.anomalies.list.useQuery({});
  const acknowledge = trpc.anomalies.acknowledge.useMutation({
    onSuccess: () => utils.anomalies.list.invalidate(),
  });

  if (list.isPending) return <Skeleton className="h-40" />;
  if (list.isError) return <QueryError retry={() => list.refetch()} />;
  if (list.data.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No anomalies on record. The detector runs clean.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-border">
      {list.data.map((a) => (
        <li key={a.id} className="flex flex-wrap items-center gap-3 py-3">
          <span
            className={cn(
              "border px-2 py-0.5 font-mono text-[11px] uppercase tracking-[0.12em]",
              SEVERITY_CLASSES[a.severity],
            )}
          >
            {a.severity}
          </span>
          <span className="font-mono text-sm text-foreground">
            {a.provider}/{a.service}
          </span>
          <span className="text-sm text-muted-foreground">
            {a.usageDate} · expected {formatCents(a.expectedCents)}, observed{" "}
            {formatCents(a.observedCents)} (
            {a.deltaPct > 0 ? "+" : ""}
            {a.deltaPct.toFixed(1)}%)
          </span>
          <span className="ml-auto">
            {a.status === "open" ? (
              <button
                type="button"
                disabled={acknowledge.isPending}
                onClick={() => acknowledge.mutate({ id: a.id })}
                className="flex min-h-[44px] cursor-pointer items-center border border-border px-4 font-mono text-xs uppercase tracking-[0.14em] text-foreground transition-colors duration-150 hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
              >
                acknowledge
              </button>
            ) : (
              <span className="font-mono text-xs uppercase tracking-[0.14em] text-muted-foreground">
                {a.status}
              </span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

function SavingsBoard() {
  const savings = trpc.savings.list.useQuery();

  if (savings.isPending) return <Skeleton className="h-32" />;
  if (savings.isError) return <QueryError retry={() => savings.refetch()} />;
  if (savings.data.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No savings actions tracked yet.
      </p>
    );
  }

  const monthlyTotal = savings.data.reduce(
    (sum, s) => sum + s.monthlySavingsCents,
    0,
  );

  return (
    <>
      <p className="mb-3 font-mono text-sm text-live">
        {formatCents(monthlyTotal)}/mo identified
      </p>
      <ul className="divide-y divide-border">
        {savings.data.map((s) => (
          <li key={s.id} className="flex items-center gap-3 py-3">
            <span className="font-mono text-xs uppercase tracking-[0.12em] text-muted-foreground">
              {s.provider}
            </span>
            <span className="text-sm text-foreground">{s.title}</span>
            <span className="ml-auto font-mono text-sm text-live">
              {formatCents(s.monthlySavingsCents)}/mo
            </span>
            <span className="font-mono text-xs uppercase tracking-[0.12em] text-muted-foreground">
              {s.status.replace("_", " ")}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function Dashboard() {
  const { theme, toggle } = useTheme();

  return (
    <div className="depth-bg min-h-dvh text-foreground">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-8">
        <header className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="led led-live" />
            <h1 className="font-mono text-lg uppercase tracking-[0.2em]">
              PipeFish CID
            </h1>
            <span className="hidden text-sm text-muted-foreground sm:inline">
              cloud cost intelligence
            </span>
          </div>
          <button
            type="button"
            onClick={toggle}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center border border-border text-foreground transition-colors duration-150 hover:bg-accent"
          >
            {theme === "dark" ? (
              <Sun className="size-4" />
            ) : (
              <Moon className="size-4" />
            )}
          </button>
        </header>

        <SpendSummary />

        <Panel title={`Daily spend · last ${DAYS}d`}>
          <DailyChart />
        </Panel>

        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title="Anomaly feed">
            <AnomalyFeed />
          </Panel>
          <Panel title="Savings workflow">
            <SavingsBoard />
          </Panel>
        </div>
      </div>
    </div>
  );
}
