import { ChevronLeft, ChevronRight, CalendarCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatLongDate, isIsoDate, MAX_DATE, MIN_DATE, saoPauloToday, shiftDay } from "@/lib/tempo-real";

interface Props {
  date: string;
  onChange: (date: string) => void;
}

export function DateBar({ date, onChange }: Props) {
  const today = saoPauloToday();
  const isToday = date === today;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center rounded-md border border-border bg-card">
        <Button variant="ghost" size="icon" className="h-9 w-9" aria-label="Dia anterior" data-testid="button-rt-prev-day" disabled={date <= MIN_DATE} onClick={() => onChange(shiftDay(date, -1))}>
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <input
          type="date"
          value={date}
          min={MIN_DATE}
          max={MAX_DATE}
          aria-label="Data do pregão"
          data-testid="input-rt-date"
          onChange={(e) => { if (isIsoDate(e.target.value)) onChange(e.target.value); }}
          className="h-9 border-x border-border bg-transparent px-2 font-mono text-sm tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <Button variant="ghost" size="icon" className="h-9 w-9" aria-label="Próximo dia" data-testid="button-rt-next-day" disabled={date >= MAX_DATE} onClick={() => onChange(shiftDay(date, 1))}>
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
      {!isToday && (
        <Button variant="outline" size="sm" className="h-9" data-testid="button-rt-today" onClick={() => onChange(today)}>
          <CalendarCheck className="mr-1.5 h-4 w-4" /> Hoje
        </Button>
      )}
      <span className="text-sm capitalize text-muted-foreground" data-testid="text-rt-date-label">
        {formatLongDate(date)}{isToday && <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-primary normal-case">hoje</span>}
      </span>
    </div>
  );
}
