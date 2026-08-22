import { useState } from "react";
import { useListAnalystOperatorDays } from "@workspace/api-client-react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { CheckCircle2, ChevronRight, ArrowRight, Plus, Scale } from "lucide-react";
import { cn } from "@/lib/utils";

function todayDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function AnalystOperator() {
  const { data: days, isLoading } = useListAnalystOperatorDays();
  const [, setLocation] = useLocation();
  const today = todayDate();
  const [pickedDate, setPickedDate] = useState("");

  const handleNew = () => setLocation(`/analista-operador/${today}`);
  const handleGo = () => { if (pickedDate) setLocation(`/analista-operador/${pickedDate}`); };

  if (isLoading) {
    return (
      <div className="p-8 max-w-3xl mx-auto space-y-4">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-24 w-full rounded-xl" />
      </div>
    );
  }

  const todayEntry = days?.find((d) => d.date === today);
  const pastDays = days?.filter((d) => d.date !== today) ?? [];

  return (
    <div className="p-8 max-w-3xl mx-auto space-y-8">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-4xl font-serif font-bold tracking-tight">Analista x Operador</h1>
          <p className="text-muted-foreground mt-2 text-lg">
            Compare sua execução real com o plano ideal. Analise seus desvios com honestidade.
          </p>
        </div>
        <Button onClick={handleNew} className="shrink-0 gap-2">
          <Plus className="h-4 w-4" />
          Registrar hoje
        </Button>
      </div>

      {/* Date picker */}
      <div className="flex items-center gap-2">
        <Input
          type="date"
          max={today}
          value={pickedDate}
          onChange={(e) => setPickedDate(e.target.value)}
          className="w-44"
        />
        <Button variant="outline" size="sm" onClick={handleGo} disabled={!pickedDate} className="gap-1.5">
          <ArrowRight className="h-4 w-4" />
          Ir para data
        </Button>
      </div>

      {/* Today highlight */}
      <div
        onClick={handleNew}
        className={cn(
          "group relative rounded-2xl border-2 p-6 cursor-pointer transition-all",
          todayEntry
            ? "border-primary/30 bg-primary/5 hover:border-primary/60"
            : "border-dashed border-border/60 hover:border-primary/40 hover:bg-secondary/20"
        )}
      >
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className={cn(
              "h-12 w-12 rounded-xl flex items-center justify-center shrink-0",
              todayEntry ? "bg-primary/10" : "bg-secondary/50"
            )}>
              <Scale className={cn("h-6 w-6", todayEntry ? "text-primary" : "text-muted-foreground")} />
            </div>
            <div>
              <p className="font-semibold text-base">
                Hoje — {format(parseISO(today), "EEEE, d 'de' MMMM", { locale: ptBR })}
              </p>
              {todayEntry ? (
                <div className="flex items-center gap-2 mt-1">
                  <Badge variant="outline" className="text-xs gap-1 border-primary/20 text-primary">
                    <CheckCircle2 className="h-3 w-3" /> Registrado
                  </Badge>
                  {todayEntry.classification !== 'pending' && (
                    <Badge variant="secondary" className="text-xs">
                      {todayEntry.classification === 'above' ? 'Acima do esperado' :
                       todayEntry.classification === 'aligned' ? 'Alinhado' : 'Abaixo do esperado'}
                    </Badge>
                  )}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground mt-0.5">
                  Ainda não registrado — clique para começar
                </p>
              )}
            </div>
          </div>
          <ChevronRight className="h-5 w-5 text-muted-foreground group-hover:text-primary transition-colors" />
        </div>
      </div>

      {/* History */}
      {pastDays.length > 0 && (
        <div className="space-y-3">
          <h2 className="font-serif text-xl font-semibold flex items-center gap-2">
            <Scale className="h-5 w-5 text-primary" />
            Histórico
          </h2>

          <div className="space-y-2">
            {pastDays.map((day) => {
              return (
                <Link key={day.id} href={`/analista-operador/${day.date}`}>
                  <div className="group flex items-center justify-between gap-4 rounded-xl border border-border/60 bg-card px-5 py-4 hover:bg-secondary/20 hover:border-border transition-colors cursor-pointer">
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="h-9 w-9 rounded-lg flex items-center justify-center shrink-0 bg-primary/10">
                        <CheckCircle2 className="h-4.5 w-4.5 text-primary" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-sm">
                          {format(parseISO(day.date), "EEEE, d 'de' MMMM 'de' yyyy", { locale: ptBR })}
                        </p>
                        <div className="flex items-center gap-2 mt-1">
                          {day.tags && day.tags.length > 0 ? (
                            day.tags.map(tag => (
                              <span key={tag} className="text-[10px] uppercase font-semibold text-muted-foreground bg-secondary px-1.5 py-0.5 rounded-md">
                                {tag.split(' - ')[0]}
                              </span>
                            ))
                          ) : (
                            <span className="text-xs text-muted-foreground italic">Nenhuma tag</span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge variant="outline" className="text-xs text-muted-foreground bg-background">
                        {day.classification === 'above' ? 'Acima' :
                         day.classification === 'aligned' ? 'Alinhado' :
                         day.classification === 'below' ? 'Abaixo' : 'Pendente'}
                      </Badge>
                      <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {(!days || days.length === 0) && (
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
