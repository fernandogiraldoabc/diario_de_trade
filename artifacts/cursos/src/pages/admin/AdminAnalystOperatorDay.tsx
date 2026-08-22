import { getGetAdminEnrollmentAnalystOperatorDayQueryKey, useGetAdminEnrollmentAnalystOperatorDay } from "@workspace/api-client-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Scale, BarChart2, Tag, BookOpen, Calculator } from "lucide-react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";

function imageSrc(value?: string | null): string | null {
  if (!value) return null;
  return value.startsWith("/objects/")
    ? `/api/storage/objects/${value.replace(/^\/objects\//, "")}`
    : value;
}

export default function AdminAnalystOperatorDay({ params }: { params: { enrollmentId: string, date: string } }) {
  const enrollmentId = parseInt(params.enrollmentId);
  const { date } = params;

  const { data: day, isLoading } = useGetAdminEnrollmentAnalystOperatorDay(enrollmentId, date, {
    query: { enabled: !!enrollmentId, queryKey: getGetAdminEnrollmentAnalystOperatorDayQueryKey(enrollmentId, date) },
  });

  if (isLoading) {
    return (
      <div className="p-8 max-w-3xl mx-auto space-y-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  const formattedDate = (() => {
    try { return format(parseISO(date), "EEEE, d 'de' MMMM 'de' yyyy", { locale: ptBR }); }
    catch { return date; }
  })();

  const trades = day?.trades ?? [];

  return (
    <div className="p-8 max-w-3xl mx-auto space-y-10">
      <div className="flex items-center gap-3 border-b border-border/50 pb-6">
        <Button variant="ghost" size="icon" asChild className="-ml-2 shrink-0">
          <Link href={`/admin/students/${enrollmentId}/analista-operador`}>
            <ArrowLeft className="h-5 w-5" />
          </Link>
        </Button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <Scale className="h-5 w-5 text-primary shrink-0" />
            <h1 className="text-2xl font-serif font-bold tracking-tight capitalize truncate">{formattedDate}</h1>
          </div>
          <p className="text-muted-foreground text-sm mt-0.5">Analista x Operador (Somente leitura)</p>
        </div>
      </div>

      {day ? (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            <div className="bg-card border border-border/60 rounded-xl p-4 flex flex-col justify-center items-center text-center shadow-sm">
              <p className="text-xs uppercase font-bold text-muted-foreground tracking-wider mb-1">R Total do Analista</p>
              <p className="text-3xl font-serif font-semibold">{day.analystTotalR != null ? day.analystTotalR.toFixed(1) : '-'}</p>
            </div>
            <div className="bg-card border border-border/60 rounded-xl p-4 flex flex-col justify-center items-center text-center shadow-sm">
              <p className="text-xs uppercase font-bold text-muted-foreground tracking-wider mb-1">R Total do Operador</p>
              <p className={cn(
                "text-3xl font-serif font-semibold",
                day.classification === 'above' ? "text-emerald-600" :
                day.classification === 'below' ? "text-rose-600" : "text-foreground"
              )}>
                {day.operatorTotalR != null ? day.operatorTotalR.toFixed(1) : '-'}
              </p>
            </div>
          </div>

          <section className="space-y-4">
            <div>
              <h2 className="font-serif text-xl font-semibold flex items-center gap-2">
                <BarChart2 className="h-5 w-5 text-primary" />
                Gráfico de Comparação
              </h2>
            </div>
            <div className="bg-card border border-border/60 rounded-xl p-5 shadow-sm">
              {imageSrc(day.comparisonImageUrl) ? (
                <img src={imageSrc(day.comparisonImageUrl)!} alt="Comparação Analista x Operador" className="rounded-lg max-w-full h-auto mx-auto border border-border/40" />
              ) : (
                <p className="text-muted-foreground text-center italic py-4">Sem imagem enviada</p>
              )}
            </div>
          </section>

          <section className="space-y-4">
            <div>
              <h2 className="font-serif text-xl font-semibold flex items-center gap-2">
                <Calculator className="h-5 w-5 text-primary" />
                Comparação R por Trade
              </h2>
            </div>
            {trades.length === 0 ? (
              <p className="text-muted-foreground italic text-center py-6 bg-card border border-border/60 rounded-xl shadow-sm">Sem trades registrados.</p>
            ) : (
              <div className="space-y-4">
                {trades.map((trade, i) => (
                  <div key={trade.id} className="bg-card border border-border/60 rounded-xl overflow-hidden shadow-sm flex flex-col md:flex-row">
                    <div className="flex flex-col justify-center items-center px-4 py-3 border-b md:border-b-0 md:border-r border-border/40 bg-secondary/20 min-w-[100px]">
                      <span className="text-xs uppercase font-bold text-muted-foreground tracking-wider mb-1">Trade</span>
                      <span className="text-xl font-serif font-bold text-foreground">#{i + 1}</span>
                    </div>
                    <div className="flex-1 p-4 grid grid-cols-2 gap-4">
                      <div>
                        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block mb-1">Analista (Ideal)</span>
                        <span className="text-lg font-mono">{trade.analystR != null ? trade.analystR.toFixed(1) : '-'}</span>
                      </div>
                      <div>
                        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block mb-1">Operador (Real)</span>
                        <span className="text-lg font-mono">{trade.operatorR != null ? trade.operatorR.toFixed(1) : '-'}</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-center p-3 border-t md:border-t-0 md:border-l border-border/40 bg-secondary/10">
                      <span className={cn(
                        "text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-widest",
                        trade.classification === 'above' ? "bg-emerald-100 text-emerald-700" :
                        trade.classification === 'aligned' ? "bg-blue-100 text-blue-700" :
                        trade.classification === 'below' ? "bg-rose-100 text-rose-700" :
                        "bg-muted text-muted-foreground"
                      )}>
                        {trade.classification === 'above' ? 'Acima' : trade.classification === 'aligned' ? 'Alinhado' : trade.classification === 'below' ? 'Abaixo' : 'Pendente'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-4">
            <div>
              <h2 className="font-serif text-xl font-semibold flex items-center gap-2">
                <BookOpen className="h-5 w-5 text-primary" />
                Reflexão do Operador
              </h2>
            </div>
            <div className="rounded-xl border border-border/60 bg-card p-5 shadow-sm min-h-[100px] whitespace-pre-wrap">
              {day.operatorText ? day.operatorText : <span className="text-muted-foreground italic">Sem reflexão registrada.</span>}
            </div>
          </section>

          <section className="space-y-4">
            <div>
              <h2 className="font-serif text-xl font-semibold flex items-center gap-2">
                <Tag className="h-5 w-5 text-primary" />
                Comportamentos Observados
              </h2>
            </div>
            {day.tags && day.tags.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {day.tags.map(tag => (
                  <Badge key={tag} variant="secondary" className="px-3 py-1.5 font-medium border-primary/20 text-primary bg-primary/5">
                    {tag.replace(/_/g, ' ')}
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground italic bg-card border border-border/60 rounded-xl p-4 shadow-sm">Nenhum comportamento marcado.</p>
            )}
          </section>
        </>
      ) : (
        <p className="text-center text-muted-foreground">Registro não encontrado.</p>
      )}
    </div>
  );
}
