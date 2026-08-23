import { useState, useMemo } from "react";
import { useListAnalystOperatorDays } from "@workspace/api-client-react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  format,
  parseISO,
  startOfMonth,
  endOfMonth,
  startOfYear,
  endOfYear,
  startOfWeek,
  endOfWeek,
  subWeeks,
  subDays,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import { CheckCircle2, ChevronRight, Plus, Scale } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from "recharts";

function toDateStr(d: Date): string {
  return format(d, "yyyy-MM-dd");
}

function todayDate(): string {
  return format(new Date(), "yyyy-MM-dd");
}

function clamp(dateStr: string, maxDate: string): string {
  return dateStr > maxDate ? maxDate : dateStr;
}

type Preset = "today" | "yesterday" | "this-week" | "last-week" | "this-month" | "this-year";

function getRange(preset: Preset): [string, string] {
  const now = new Date();
  const today = toDateStr(now);
  switch (preset) {
    case "today":
      return [today, today];
    case "yesterday": {
      const y = toDateStr(subDays(now, 1));
      return [y, y];
    }
    case "this-week":
      return [
        toDateStr(startOfWeek(now, { weekStartsOn: 1 })),
        clamp(toDateStr(endOfWeek(now, { weekStartsOn: 1 })), today),
      ];
    case "last-week": {
      const lw = subWeeks(now, 1);
      return [
        toDateStr(startOfWeek(lw, { weekStartsOn: 1 })),
        clamp(toDateStr(endOfWeek(lw, { weekStartsOn: 1 })), today),
      ];
    }
    case "this-month":
      return [toDateStr(startOfMonth(now)), clamp(toDateStr(endOfMonth(now)), today)];
    case "this-year":
      return [toDateStr(startOfYear(now)), today];
  }
}

const QUICK_PRESETS: { label: string; preset: Preset }[] = [
  { label: "Hoje", preset: "today" },
  { label: "Ontem", preset: "yesterday" },
  { label: "Esta semana", preset: "this-week" },
  { label: "Semana passada", preset: "last-week" },
  { label: "Este mês", preset: "this-month" },
  { label: "Este ano", preset: "this-year" },
];

export default function AnalystOperator() {
  const { data: days, isLoading } = useListAnalystOperatorDays();
  const [, setLocation] = useLocation();
  const today = todayDate();

  const [dateRange, setDateRange] = useState<[string, string]>(() => getRange("this-month"));
  const [startDate, endDate] = dateRange;
  const [pickedDate, setPickedDate] = useState("");

  const handleNew = () => setLocation(`/analista-operador/${today}`);
  const handleGo = () => { if (pickedDate) setLocation(`/analista-operador/${pickedDate}`); };

  const applyPreset = (preset: Preset) => setDateRange(getRange(preset));

  const filteredDays = useMemo(() => {
    if (!days) return [];
    return [...days]
      .filter((d) => d.date >= startDate && d.date <= endDate)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [days, startDate, endDate]);

  const chartData = useMemo(() => {
    return filteredDays
      .filter((d) => d.analystTotalR !== null || d.operatorTotalR !== null)
      .map((d) => ({
        date: format(parseISO(d.date), "d/M"),
        Analista: d.analystTotalR,
        Operador: d.operatorTotalR,
      }));
  }, [filteredDays]);

  if (isLoading) {
    return (
      <div className="p-8 max-w-4xl mx-auto space-y-4">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-12 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
        <Skeleton className="h-20 w-full rounded-xl" />
      </div>
    );
  }

  const hasAnyDays = days && days.length > 0;

  return (
    <div className="p-8 max-w-4xl mx-auto space-y-8">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-4xl font-serif font-bold tracking-tight">Analista x Operador</h1>
          <p className="text-muted-foreground mt-2 text-lg">
            Compare sua execução real com o plano ideal. Analise seus desvios com honestidade.
          </p>
        </div>
        <Button onClick={handleNew} className="shrink-0 gap-2" data-testid="button-registrar-hoje">
          <Plus className="h-4 w-4" />
          Registrar hoje
        </Button>
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-border/60 bg-card p-5 shadow-sm space-y-4">
        {/* Quick presets */}
        <div className="flex flex-wrap gap-2">
          {QUICK_PRESETS.map(({ label, preset }) => (
            <Button
              key={preset}
              variant="outline"
              size="sm"
              className="h-8 text-xs rounded-full"
              onClick={() => applyPreset(preset)}
              data-testid={`button-preset-${preset}`}
            >
              {label}
            </Button>
          ))}
        </div>

        {/* Date range inputs */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-muted-foreground whitespace-nowrap">
              Data inicial
            </label>
            <Input
              type="date"
              value={startDate}
              max={endDate || today}
              onChange={(e) => setDateRange([e.target.value, endDate])}
              className="w-40 h-8 text-sm"
              data-testid="input-start-date"
            />
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-muted-foreground whitespace-nowrap">
              Data final
            </label>
            <Input
              type="date"
              value={endDate}
              min={startDate}
              max={today}
              onChange={(e) => setDateRange([startDate, e.target.value])}
              className="w-40 h-8 text-sm"
              data-testid="input-end-date"
            />
          </div>
        </div>

        {/* Navigate to specific date */}
        <div className="flex items-center gap-2 pt-1 border-t border-border/40">
          <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">
            Ir para data específica:
          </span>
          <Input
            type="date"
            value={pickedDate}
            max={today}
            onChange={(e) => setPickedDate(e.target.value)}
            className="w-40 h-8 text-sm"
            data-testid="input-picked-date"
          />
          <Button
            variant="outline"
            size="sm"
            className="h-8 text-xs gap-1.5"
            onClick={handleGo}
            disabled={!pickedDate}
            data-testid="button-go-to-date"
          >
            Abrir
          </Button>
        </div>
      </div>

      {/* Chart */}
      {chartData.length > 0 && (
        <div className="rounded-xl border border-border/60 bg-card p-5 shadow-sm">
          <h2 className="font-serif text-lg font-semibold mb-4">
            Divergência entre o Analista e o Operador
          </h2>
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={chartData} margin={{ top: 4, right: 16, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.5} />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
                axisLine={false}
                tickLine={false}
                label={{ value: "Data", position: "insideBottom", offset: -2, fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
              />
              <YAxis
                tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
                axisLine={false}
                tickLine={false}
                width={32}
              />
              <Tooltip
                contentStyle={{
                  borderRadius: "8px",
                  border: "1px solid hsl(var(--border))",
                  backgroundColor: "hsl(var(--card))",
                  fontSize: 13,
                }}
                labelStyle={{ fontWeight: 600, marginBottom: 4 }}
              />
              <Legend
                wrapperStyle={{ fontSize: 13, paddingTop: 12 }}
                iconType="circle"
                iconSize={8}
              />
              <Line
                type="monotone"
                dataKey="Analista"
                stroke="#3b82f6"
                strokeWidth={2.5}
                dot={{ r: 4, fill: "#3b82f6", strokeWidth: 0 }}
                activeDot={{ r: 5 }}
                connectNulls
              />
              <Line
                type="monotone"
                dataKey="Operador"
                stroke="#ef4444"
                strokeWidth={2.5}
                dot={{ r: 4, fill: "#ef4444", strokeWidth: 0 }}
                activeDot={{ r: 5 }}
                connectNulls
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* History list */}
      {filteredDays.length > 0 ? (
        <div className="space-y-3">
          <h2 className="font-serif text-xl font-semibold flex items-center gap-2">
            <Scale className="h-5 w-5 text-primary" />
            Registros
          </h2>
          <div className="space-y-2">
            {[...filteredDays].reverse().map((day) => (
              <Link key={day.id} href={`/analista-operador/${day.date}`}>
                <div className="group flex items-center justify-between gap-4 rounded-xl border border-border/60 bg-card px-5 py-4 hover:bg-secondary/20 hover:border-border transition-colors cursor-pointer">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="h-9 w-9 rounded-lg flex items-center justify-center shrink-0 bg-primary/10">
                      <CheckCircle2 className="h-4.5 w-4.5 text-primary" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-medium text-sm capitalize">
                        {format(parseISO(day.date), "EEEE, d 'de' MMMM 'de' yyyy", { locale: ptBR })}
                      </p>
                      {(day.analystTotalR !== null || day.operatorTotalR !== null) && (
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Analista {day.analystTotalR?.toFixed(1) ?? "—"} · Operador {day.operatorTotalR?.toFixed(1) ?? "—"}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge
                      variant="outline"
                      className={cn(
                        "text-xs",
                        day.classification === "above" && "border-emerald-500/30 text-emerald-600 bg-emerald-50 dark:bg-emerald-950/30",
                        day.classification === "below" && "border-rose-500/30 text-rose-600 bg-rose-50 dark:bg-rose-950/30",
                        day.classification === "aligned" && "border-blue-500/30 text-blue-600 bg-blue-50 dark:bg-blue-950/30",
                      )}
                    >
                      {day.classification === "above" ? "Acima" :
                       day.classification === "aligned" ? "Alinhado" :
                       day.classification === "below" ? "Abaixo" : "Pendente"}
                    </Badge>
                    <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      ) : hasAnyDays ? (
        <div className="py-10 text-center rounded-xl border border-dashed border-border/50">
          <p className="text-muted-foreground text-sm">Nenhum registro encontrado no período selecionado.</p>
        </div>
      ) : (
        <div className="py-16 text-center border-2 border-dashed border-border/50 rounded-2xl bg-secondary/10">
          <Scale className="h-12 w-12 text-muted-foreground mx-auto mb-4 opacity-40" />
          <h3 className="text-2xl font-serif font-medium mb-2">Comece sua análise hoje</h3>
          <p className="text-muted-foreground max-w-sm mx-auto mb-6">
            Compare o que você planejou (Analista) com o que você realmente executou (Operador).
          </p>
          <Button onClick={handleNew} size="lg" className="gap-2">
            <Plus className="h-4 w-4" /> Criar primeiro registro
          </Button>
        </div>
      )}
    </div>
  );
}
