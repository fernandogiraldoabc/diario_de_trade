import type { RtEvent } from "@workspace/api-client-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/lib/tempo-real";

interface Props {
  event: RtEvent;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  id?: string;
  testId?: string;
}

export function ValueField({ event, value, onChange, disabled, invalid, id, testId = "input-rt-value" }: Props) {
  if (event.kind === "boolean") {
    return (
      <div role="radiogroup" aria-label="Resposta" className="inline-flex rounded-md border border-border bg-background p-0.5" id={id}>
        {[{ v: "true", l: "Sim" }, { v: "false", l: "Não" }].map((opt) => {
          const on = value === opt.v;
          return (
            <button
              key={opt.v}
              type="button"
              role="radio"
              aria-checked={on}
              disabled={disabled}
              data-testid={`${testId}-${opt.v}`}
              onClick={() => onChange(on ? "" : opt.v)}
              className={cn(
                "min-w-16 rounded px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
                on ? (opt.v === "true" ? "bg-primary text-primary-foreground" : "bg-foreground text-background") : "text-muted-foreground hover:bg-muted",
              )}
            >
              {opt.l}
            </button>
          );
        })}
      </div>
    );
  }
  if (event.kind === "choice") {
    return (
      <Select value={value || undefined} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger id={id} data-testid={testId} className={cn("h-9", invalid && "border-destructive")}>
          <SelectValue placeholder="Escolha uma opção" />
        </SelectTrigger>
        <SelectContent>
          {event.options.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
        </SelectContent>
      </Select>
    );
  }
  const numeric = event.kind === "integer" || event.kind === "decimal";
  const limits = [event.minimum !== null ? `mín. ${formatNumber(event.minimum)}` : "", event.maximum !== null ? `máx. ${formatNumber(event.maximum)}` : ""].filter(Boolean).join(" · ");
  return (
    <div className="flex items-center gap-2">
      <Input
        id={id}
        data-testid={testId}
        value={value}
        disabled={disabled}
        aria-invalid={invalid}
        inputMode={numeric ? (event.kind === "integer" ? "numeric" : "decimal") : "text"}
        maxLength={numeric ? 40 : 2000}
        placeholder={numeric ? (event.kind === "integer" ? "ex.: -35" : "ex.: 1,25") : "Resposta curta"}
        onChange={(e) => onChange(e.target.value)}
        className={cn("h-9", numeric && "font-mono tabular-nums max-w-40", invalid && "border-destructive")}
      />
      {numeric && (event.unit || limits) && (
        <span className="shrink-0 text-xs text-muted-foreground">
          {event.unit}{event.unit && limits ? " · " : ""}{limits}
        </span>
      )}
    </div>
  );
}
