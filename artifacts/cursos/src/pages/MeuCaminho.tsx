import { useState } from "react";
import { useAuth } from "@workspace/replit-auth-web";
import { readSelectedDate, persistSelectedDate } from "@/lib/persisted-date-range";
import { useListJournalDays } from "@workspace/api-client-react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { CalendarDays, CheckCircle2, ChevronRight, ArrowRight, Plus, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";

function todayDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function MeuCaminho() {
  const { user } = useAuth();
  if (!user) return null;
  const storageKey = `meu-caminho:selected-date:v1:${user.id}`;
  return <MeuCaminhoContent key={storageKey} storageKey={storageKey} />;
}

function MeuCaminhoContent({ storageKey }: { storageKey: string }) {
  const { data: days, isLoading } = useListJournalDays();
  const [, setLocation] = useLocation();
  const today = todayDate();
  const [pickedDate, updatePickedDate] = useState(() => readSelectedDate(storageKey, today));
  const setPickedDate = (date: string) => {
    updatePickedDate(date);
    persistSelectedDate(storageKey, date, today);
  };

  const handleNew = () => setLocation(`/meu-caminho/${today}`);
  const handleGo = () => { if (pickedDate) setLocation(`/meu-caminho/${pickedDate}`); };

  if (isLoading) {
    return (
      <div className="p-8 max-w-3xl mx-auto space-y-4">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-24 w-full rounded-xl" />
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
          <h1 className="text-4xl font-serif font-bold tracking-tight">Meu Caminho</h1>
          <p className="text-muted-foreground mt-2 text-lg">
            Seu diário de trading. Registre, reflita e evolua.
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
              <CalendarDays className={cn("h-6 w-6", todayEntry ? "text-primary" : "text-muted-foreground")} />
            </div>
            <div>
              <p className="font-semibold text-base">
                Hoje — {format(parseISO(today), "EEEE, d 'de' MMMM", { locale: ptBR })}
              </p>
              {todayEntry ? (
                <div className="flex items-center gap-2 mt-1">
                  {todayEntry.bestOfDay && todayEntry.worstOfDay ? (
                    <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200 text-xs gap-1">
                      <CheckCircle2 className="h-3 w-3" /> Reflexão completa
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-xs text-amber-600 border-amber-300 bg-amber-50">
                      Reflexão incompleta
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
            <TrendingUp className="h-5 w-5 text-primary" />
            Histórico
          </h2>

          <div className="space-y-2">
            {pastDays.map((day) => {
              const isComplete = !!(day.bestOfDay && day.worstOfDay);
              return (
                <Link key={day.id} href={`/meu-caminho/${day.date}`}>
                  <div className="group flex items-center justify-between gap-4 rounded-xl border border-border/60 bg-card px-5 py-4 hover:bg-secondary/20 hover:border-border transition-colors cursor-pointer">
                    <div className="flex items-center gap-4 min-w-0">
                      <div className={cn(
                        "h-9 w-9 rounded-lg flex items-center justify-center shrink-0",
                        isComplete ? "bg-emerald-100" : "bg-secondary/60"
                      )}>
                        {isComplete
                          ? <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600" />
                          : <CalendarDays className="h-4 w-4 text-muted-foreground" />}
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-sm">
                          {format(parseISO(day.date), "EEEE, d 'de' MMMM 'de' yyyy", { locale: ptBR })}
                        </p>
                        {day.bestOfDay ? (
                          <p className="text-xs text-muted-foreground truncate mt-0.5">
                            ✦ {day.bestOfDay}
                          </p>
                        ) : (
                          <p className="text-xs text-muted-foreground mt-0.5 italic">Sem reflexão registrada</p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {isComplete ? (
                        <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200 text-xs">
                          Completo
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-xs text-muted-foreground">
                          Incompleto
                        </Badge>
                      )}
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
          <TrendingUp className="h-12 w-12 text-muted-foreground mx-auto mb-4 opacity-40" />
          <h3 className="text-2xl font-serif font-medium mb-2">Comece hoje</h3>
          <p className="text-muted-foreground max-w-sm mx-auto mb-6">
            Registre seus trades, o relatório de performance e reflita sobre o que fez de melhor e de pior.
          </p>
          <Button onClick={handleNew} size="lg" className="gap-2">
            <Plus className="h-4 w-4" /> Criar primeiro registro
          </Button>
        </div>
      )}
    </div>
  );
}
