import { useGetAdminEnrollmentJournal, useGetAdminEnrollmentProgress } from "@workspace/api-client-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, CalendarDays, CheckCircle2, ChevronRight, TrendingUp, User } from "lucide-react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";

export default function AdminStudentJournal({ params }: { params: { enrollmentId: string } }) {
  const enrollmentId = parseInt(params.enrollmentId);

  const { data: progress, isLoading: loadingProgress } = useGetAdminEnrollmentProgress(enrollmentId, {
    query: { enabled: !!enrollmentId },
  });
  const { data: days, isLoading: loadingDays } = useGetAdminEnrollmentJournal(enrollmentId, {
    query: { enabled: !!enrollmentId },
  });

  const isLoading = loadingProgress || loadingDays;

  if (isLoading) {
    return (
      <div className="p-8 max-w-3xl mx-auto space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-20 w-full rounded-xl" />
        <Skeleton className="h-20 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="p-8 max-w-3xl mx-auto space-y-8">
      {/* Header */}
      <div className="flex items-center gap-4 border-b border-border/50 pb-6">
        <Button variant="ghost" size="icon" asChild className="-ml-2">
          <Link href={`/admin/students/${enrollmentId}`}>
            <ArrowLeft className="h-5 w-5" />
          </Link>
        </Button>
        <div className="flex-1 min-w-0">
          <h1 className="text-3xl font-serif font-bold tracking-tight flex items-center gap-2">
            <TrendingUp className="h-7 w-7 text-primary" />
            Meu Caminho
          </h1>
          <p className="text-muted-foreground mt-1">Diário de trading do aluno (somente leitura).</p>
        </div>
        <Button asChild variant="outline" className="shrink-0">
          <Link href={`/admin/students/${enrollmentId}/analista-operador`}>
            Analista x Operador
          </Link>
        </Button>
      </div>

      {/* Student info */}
      {progress && (
        <div className="flex items-center gap-3 bg-card border border-border/60 rounded-xl px-5 py-4 shadow-sm">
          <div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
            <User className="h-4 w-4 text-primary" />
          </div>
          <div className="min-w-0">
            <p className="font-semibold leading-tight truncate">{progress.studentName || "Aluno sem nome"}</p>
            <p className="text-xs text-muted-foreground truncate">{progress.studentEmail}</p>
          </div>
          <div className="ml-auto shrink-0">
            <Badge variant="outline" className="text-xs">
              {days?.length ?? 0} {(days?.length ?? 0) === 1 ? "dia registrado" : "dias registrados"}
            </Badge>
          </div>
        </div>
      )}

      {/* Days list */}
      {!days || days.length === 0 ? (
        <div className="py-16 text-center border-2 border-dashed border-border/40 rounded-2xl bg-secondary/10">
          <CalendarDays className="h-10 w-10 text-muted-foreground mx-auto mb-3 opacity-40" />
          <p className="text-muted-foreground font-medium">Este aluno ainda não tem registros.</p>
        </div>
      ) : (
        <div className="space-y-3">
          <h2 className="font-serif text-lg font-semibold text-muted-foreground">Histórico</h2>
          <div className="space-y-2">
            {days.map((day) => {
              const isComplete = !!(day.bestOfDay && day.worstOfDay);
              return (
                <Link key={day.id} href={`/admin/students/${enrollmentId}/journal/${day.date}`}>
                  <div className="group flex items-center justify-between gap-4 rounded-xl border border-border/60 bg-card px-5 py-4 hover:bg-secondary/20 hover:border-border transition-colors cursor-pointer">
                    <div className="flex items-center gap-4 min-w-0">
                      <div className={cn(
                        "h-9 w-9 rounded-lg flex items-center justify-center shrink-0",
                        isComplete ? "bg-emerald-100" : "bg-secondary/60"
                      )}>
                        {isComplete
                          ? <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          : <CalendarDays className="h-4 w-4 text-muted-foreground" />}
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-sm capitalize">
                          {format(parseISO(day.date), "EEEE, d 'de' MMMM 'de' yyyy", { locale: ptBR })}
                        </p>
                        {day.bestOfDay ? (
                          <p className="text-xs text-muted-foreground truncate mt-0.5">✦ {day.bestOfDay}</p>
                        ) : (
                          <p className="text-xs text-muted-foreground mt-0.5 italic">Sem reflexão</p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {isComplete ? (
                        <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200 text-xs">Completo</Badge>
                      ) : (
                        <Badge variant="outline" className="text-xs text-muted-foreground">Incompleto</Badge>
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
    </div>
  );
}
