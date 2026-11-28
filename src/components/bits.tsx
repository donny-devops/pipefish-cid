import { type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { fmtDelta } from "@/lib/format";

/* ------------------------------------------------------------------ */
/* Panel — the console's base vessel: hairline border, flat, no nesting */
/* ------------------------------------------------------------------ */
export function Panel({
  children,
  className,
  id,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section
      id={id}
      className={cn("panel flex min-w-0 scroll-mt-14 flex-col", className)}
    >
      {children}
    </section>
  );
}

export function PanelHeader({
  title,
  hint,
  right,
}: {
  title: string;
  hint?: string;
  right?: ReactNode;
}) {
  return (
    <header className="flex min-h-[44px] items-center justify-between gap-3 border-b border-border px-4 py-2.5">
      <div className="min-w-0">
        <h2 className="label-caps truncate">{title}</h2>
        {hint ? (
          <p className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground/70">
            {hint}
          </p>
        ) : null}
      </div>
      {right ? <div className="flex shrink-0 items-center gap-2">{right}</div> : null}
    </header>
  );
}

/* ------------------------------------------------------------------ */
/* Delta badge — semantic color: down spend = good (mint)              */
/* ------------------------------------------------------------------ */
export function DeltaBadge({
  pct,
  invertGood = true,
  className,
}: {
  pct: number | null;
  invertGood?: boolean;
  className?: string;
}) {
  if (pct === null) {
    return (
      <span className={cn("font-mono text-[11px] text-muted-foreground", className)}>
        — no prior
      </span>
    );
  }
  const positive = pct > 0;
  const good = invertGood ? !positive : positive;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 border px-1.5 py-0.5 font-mono text-[11px] tnum",
        good
          ? "border-ok/40 bg-ok/10 text-ok"
          : "border-crit/40 bg-crit/10 text-crit",
        className,
      )}
    >
      <span aria-hidden>{positive ? "▲" : "▼"}</span>
      {fmtDelta(pct)}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Loading + empty states                                             */
/* ------------------------------------------------------------------ */
export function PanelSkeleton({ rows = 4, height }: { rows?: number; height?: number }) {
  return (
    <div className="flex flex-1 flex-col gap-2 p-4" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="skeleton-pulse bg-panel-2"
          style={{ height: height ?? 14, width: `${88 - i * 9}%` }}
        />
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="m-4 flex flex-1 flex-col items-center justify-center border border-dashed border-border px-6 py-10 text-center">
      <span className="led led-off mb-3" />
      <p className="font-mono text-xs uppercase tracking-[0.14em] text-muted-foreground">
        {title}
      </p>
      {hint ? <p className="mt-1 max-w-[42ch] text-xs text-muted-foreground/80">{hint}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="m-4 flex flex-1 flex-col items-center justify-center border border-dashed border-crit/50 px-6 py-10 text-center">
      <span className="led led-crit mb-3" />
      <p className="font-mono text-xs uppercase tracking-[0.14em] text-crit">
        telemetry link failed
      </p>
      <p className="mt-1 max-w-[42ch] text-xs text-muted-foreground">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 min-h-[44px] cursor-pointer border border-live/50 bg-live/10 px-4 font-mono text-xs uppercase tracking-[0.12em] text-live transition-colors duration-150 hover:bg-live/20 active:bg-live/30"
      >
        retry link
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Provider + status chips                                            */
/* ------------------------------------------------------------------ */
export function ProviderChip({ provider }: { provider: string }) {
  const meta =
    { aws: "AWS", azure: "AZ", gcp: "GCP" }[provider] ?? provider.toUpperCase();
  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-muted-foreground">
      <span
        className="inline-block h-[7px] w-[7px]"
        style={{
          background:
            { aws: "#fb923c", azure: "#22d3ee", gcp: "#f055c3" }[provider] ??
            "#64748b",
        }}
      />
      {meta}
    </span>
  );
}
