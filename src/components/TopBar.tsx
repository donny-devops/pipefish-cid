import { cn } from "@/lib/utils";
import { useTheme } from "@/hooks/useTheme";

const RANGES = [7, 30, 90, 120] as const;
export type RangeDays = (typeof RANGES)[number];

const NAV = [
  { href: "#overview", label: "Overview" },
  { href: "#breakdown", label: "Breakdown" },
  { href: "#anomalies", label: "Anomalies" },
  { href: "#savings", label: "Savings" },
  { href: "#resources", label: "Resources" },
];

export function TopBar({
  days,
  onDays,
  openAnomalies,
  onExport,
}: {
  days: RangeDays;
  onDays: (d: RangeDays) => void;
  openAnomalies: number;
  onExport: () => void;
}) {
  const { theme, toggle } = useTheme();

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-panel/90 backdrop-blur-md">
      <div className="mx-auto flex h-12 max-w-[1600px] items-center gap-3 px-3 sm:px-4">
        {/* brand */}
        <a
          href="#overview"
          className="flex min-h-[44px] shrink-0 items-center gap-2.5"
          aria-label="PipeFish CID home"
        >
          <RadarMark />
          <span className="hidden font-mono text-[13px] font-semibold tracking-[0.18em] text-foreground sm:inline">
            PIPEFISH CID
          </span>
        </a>

        {/* live badge */}
        <span className="hidden items-center gap-1.5 border border-live/40 bg-live/10 px-2 py-1 md:inline-flex">
          <span className="led pulse" />
          <span className="font-mono text-[10px] font-medium uppercase tracking-[0.16em] text-live">
            Live
          </span>
        </span>

        {/* nav — desktop */}
        <nav className="ml-2 hidden items-center gap-1 lg:flex" aria-label="Sections">
          {NAV.map((n) => (
            <a
              key={n.href}
              href={n.href}
              className="flex min-h-[44px] items-center px-2.5 font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground transition-colors duration-150 hover:text-live"
            >
              {n.label}
            </a>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          {/* anomaly LED cluster */}
          <span
            className="hidden items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground sm:flex"
            title={`${openAnomalies} open anomalies`}
          >
            <span className={openAnomalies > 0 ? "led led-crit pulse" : "led"} />
            {openAnomalies} open
          </span>

          {/* range selector */}
          <div
            role="group"
            aria-label="Time range"
            className="flex border border-border"
          >
            {RANGES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => onDays(r)}
                aria-pressed={days === r}
                className={cn(
                  "min-h-[44px] min-w-[44px] cursor-pointer px-1 font-mono text-[11px] tnum transition-colors duration-150 sm:min-w-0 sm:px-3",
                  days === r
                    ? "bg-live/15 text-live"
                    : "text-muted-foreground hover:bg-panel-2 hover:text-foreground",
                )}
              >
                {r}D
              </button>
            ))}
          </div>

          {/* export */}
          <button
            type="button"
            onClick={onExport}
            className="hidden min-h-[44px] cursor-pointer items-center gap-2 border border-border px-3 font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground transition-colors duration-150 hover:border-live/50 hover:text-live active:bg-live/10 sm:inline-flex"
          >
            <DownloadIcon />
            CSV
          </button>

          {/* theme toggle */}
          <button
            type="button"
            onClick={toggle}
            aria-label={theme === "dark" ? "Switch to daylight theme" : "Switch to dark theme"}
            className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center border border-border text-muted-foreground transition-colors duration-150 hover:border-live/50 hover:text-live"
          >
            {theme === "dark" ? <SunIcon /> : <MoonIcon />}
          </button>
        </div>
      </div>
    </header>
  );
}

function RadarMark() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="10" stroke="hsl(var(--line-strong))" strokeWidth="1" />
      <circle cx="12" cy="12" r="6" stroke="hsl(var(--line-strong))" strokeWidth="1" strokeDasharray="2 3" />
      <path d="M12 12 L19 7" stroke="hsl(var(--live))" strokeWidth="1.5" />
      <circle cx="12" cy="12" r="2" fill="hsl(var(--live))" />
      <circle cx="17" cy="15" r="1.4" fill="hsl(var(--pulse))" />
    </svg>
  );
}

function SunIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M12 3v12m0 0 4-4m-4 4-4-4M4 21h16" />
    </svg>
  );
}
