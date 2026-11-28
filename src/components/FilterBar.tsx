import { cn } from "@/lib/utils";
import type { CostFilter } from "@contracts/types";

type Option<T extends string> = { value: T; label: string };

function SegGroup<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Option<T>[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="label-caps shrink-0">{label}</span>
      <div role="group" aria-label={label} className="flex flex-wrap border border-border">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            aria-pressed={value === o.value}
            className={cn(
              "min-h-[44px] cursor-pointer px-2.5 font-mono text-[11px] uppercase tracking-[0.08em] transition-colors duration-150 sm:min-h-[36px]",
              value === o.value
                ? "bg-live/15 text-live"
                : "text-muted-foreground hover:bg-panel-2 hover:text-foreground",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function FilterBar({
  filter,
  onChange,
}: {
  filter: CostFilter;
  onChange: (f: CostFilter) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border border-border bg-panel px-4 py-3">
      <SegGroup
        label="Env"
        value={filter.environment}
        onChange={(environment) => onChange({ ...filter, environment })}
        options={[
          { value: "all", label: "All" },
          { value: "prod", label: "Prod" },
          { value: "staging", label: "Stg" },
          { value: "dev", label: "Dev" },
        ]}
      />
      <SegGroup
        label="Provider"
        value={filter.provider}
        onChange={(provider) => onChange({ ...filter, provider })}
        options={[
          { value: "all", label: "All" },
          { value: "aws", label: "AWS" },
          { value: "azure", label: "Azure" },
          { value: "gcp", label: "GCP" },
        ]}
      />
      <SegGroup
        label="Team"
        value={filter.team}
        onChange={(team) => onChange({ ...filter, team })}
        options={[
          { value: "all", label: "All" },
          { value: "platform", label: "Platform" },
          { value: "data", label: "Data" },
          { value: "backend", label: "Backend" },
          { value: "frontend", label: "Frontend" },
          { value: "ml", label: "ML" },
        ]}
      />
    </div>
  );
}
