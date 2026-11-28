import { fmtDay, fmtUsd } from "@/lib/format";
import type { anomalies } from "@db/schema";

type Anomaly = typeof anomalies.$inferSelect;

/** Marquee alert ticker — duplicated track for a seamless loop, pauses on hover. */
export function Ticker({ items }: { items: Anomaly[] }) {
  if (items.length === 0) return null;

  const chips = items.map((a) => (
    <a
      key={a.id}
      href="#anomalies"
      className="mx-4 inline-flex min-h-[36px] items-center gap-2 whitespace-nowrap font-mono text-[11px] text-muted-foreground transition-colors duration-150 hover:text-live"
    >
      <span
        className={
          a.severity === "critical"
            ? "led led-crit"
            : a.severity === "warning"
              ? "led led-warn"
              : "led led-info"
        }
      />
      <span className="uppercase tracking-[0.1em] text-foreground/90">
        {a.service}
      </span>
      <span className="tnum text-crit">+{Number(a.deltaPct).toFixed(0)}%</span>
      <span className="tnum">{fmtUsd(Number(a.actualUsd) - Number(a.expectedUsd))}/day excess</span>
      <span className="text-muted-foreground/60">{fmtDay(a.day)}</span>
    </a>
  ));

  return (
    <div
      className="overflow-hidden border-b border-border bg-[hsl(var(--ticker-bg))]"
      role="marquee"
      aria-label="Recent cost anomalies"
    >
      <div className="ticker-track flex w-max">
        <div className="flex">{chips}</div>
        <div className="flex" aria-hidden="true">
          {chips.map((c, i) => ({ ...c, key: `dup-${i}` }))}
        </div>
      </div>
    </div>
  );
}
