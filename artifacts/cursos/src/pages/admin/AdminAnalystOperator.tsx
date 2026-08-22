import {
  getGetAdminEnrollmentAnalystOperatorDaysQueryKey,
  getGetAdminEnrollmentProgressQueryKey,
  useGetAdminEnrollmentAnalystOperatorDays,
  useGetAdminEnrollmentProgress,
} from "@workspace/api-client-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, CheckCircle2, ChevronRight, User, Scale } from "lucide-react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";

export default function AdminAnalystOperator({ params }: { params: { enrollmentId: string } }) {
  const enrollmentId = parseInt(params.enrollmentId);

  const { data: progress, isLoading: loadingProgress } = useGetAdminEnrollmentProgress(enrollmentId, {
    query: { enabled: !!enrollmentId, queryKey: getGetAdminEnrollmentProgressQueryKey(enrollmentId) },
  });
  const { data: days, isLoading: loadingDays } = useGetAdminEnrollmentAnalystOperatorDays(enrollmentId, {
    query: { enabled: !!enrollmentId, queryKey: getGetAdminEnrollmentAnalystOperatorDaysQueryKey(enrollmentId) },
  });

  const isLoading = loadingProgress || loadingDays;

  if (isLoading) {
    return (
      <div className="p-8 max-w-3xl mx-auto space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-20 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="p-8 max-w-3xl mx-auto space-y-8">
      <div className="flex items-center gap-4 border-b border-border/50 pb-6">
        <Button variant="ghost" size="icon" asChild className="-ml-2">
          <Link href={`/admin/students/${enrollmentId}/journal`}>
            <ArrowLeft className="h-5 w-5" />
          </Link>
        </Button>
        <div>
          <h1 className="text-3xl font-serif font-bold tracking-tight flex items-center gap-2">
            <Scale className="h-7 w-7 text-primary" />
            Analista x Operador
          </h1>
          <p className="text-muted-foreground mt-1">Comparação de execuções do aluno (somente leitura).</p>
        </div>
      </div>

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
              {days?.length ?? 0} {(days?.length ?? 0) === 1 ? "registro" : "registros"}
            </Badge>
          </div>
        </div>
      )}

      {!days || days.length === 0 ? (
        <div className="py-16 text-center border-2 border-dashed border-border/40 rounded-2xl bg-secondary/10">
          <Scale className="h-10 w-10 text-muted-foreground mx-auto mb-3 opacity-40" />
          <p className="text-muted-foreground font-medium">Este aluno ainda não tem registros de comparação.</p>
        </div>
      ) : (
        <div className="space-y-3">
          <h2 className="font-serif text-lg font-semibold text-muted-foreground">Histórico</h2>
          <div className="space-y-2">
            {days.map((day) => {
              return (
                <Link key={day.id} href={`/admin/students/${enrollmentId}/analista-operador/${day.date}`}>
                  <div className="group flex items-center justify-between gap-4 rounded-xl border border-border/60 bg-card px-5 py-4 hover:bg-secondary/20 hover:border-border transition-colors cursor-pointer">
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="h-9 w-9 rounded-lg flex items-center justify-center shrink-0 bg-primary/10">
                        <CheckCircle2 className="h-4.5 w-4.5 text-primary" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-sm capitalize">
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
    </div>
  );
}
