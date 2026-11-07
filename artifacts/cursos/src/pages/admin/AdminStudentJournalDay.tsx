import { useGetAdminEnrollmentJournalDay, useGetAdminEnrollmentProgress } from "@workspace/api-client-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { PerformanceReportImage } from "@/components/journal/PerformanceReportImage";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  ArrowLeft, AlertTriangle, BarChart2, ImageIcon, Star, TrendingUp,
} from "lucide-react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";

function imgSrc(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith("/objects/")) return `/api/storage/objects/${url.replace(/^\/objects\//, "")}`;
  return url;
}

function TradeReadOnly({
  trade,
  index,
}: {
  trade: { id: number; imageUrl?: string | null; text?: string | null; order: number };
  index: number;
}) {
  const src = imgSrc(trade.imageUrl);
  return (
    <div className="bg-card border border-border/60 rounded-xl overflow-hidden shadow-sm">
      <div className="px-4 py-3 border-b border-border/40 bg-secondary/20">
        <span className="text-sm font-semibold text-muted-foreground">Trade #{index + 1}</span>
      </div>
      <div className="p-4 space-y-3">
        {src ? (
          <div className="rounded-xl overflow-hidden border border-border/60">
            <img src={src} alt={`trade ${index + 1}`} className="w-full object-contain max-h-[400px] bg-muted/20" />
          </div>
        ) : (
          <div className="flex items-center gap-2 py-6 text-muted-foreground justify-center border-2 border-dashed border-border/40 rounded-xl">
            <ImageIcon className="h-5 w-5" />
            <span className="text-sm">Sem imagem</span>
          </div>
        )}
        {trade.text && (
          <p className="text-sm text-muted-foreground whitespace-pre-wrap">{trade.text}</p>
        )}
      </div>
    </div>
  );
}

export default function AdminStudentJournalDay({
  params,
}: {
  params: { enrollmentId: string; date: string };
}) {
  const enrollmentId = parseInt(params.enrollmentId);
  const { date } = params;

  const { data: progress } = useGetAdminEnrollmentProgress(enrollmentId, {
    query: { enabled: !!enrollmentId },
  });
  const { data: day, isLoading } = useGetAdminEnrollmentJournalDay(enrollmentId, date, {
    query: { enabled: !!enrollmentId },
  });

  const formattedDate = (() => {
    try { return format(parseISO(date), "EEEE, d 'de' MMMM 'de' yyyy", { locale: ptBR }); }
    catch { return date; }
  })();

  const perfSrc = imgSrc(day?.performanceImageUrl);

  if (isLoading) {
    return (
      <div className="p-8 max-w-3xl mx-auto space-y-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (!day) {
    return (
      <div className="p-8 text-center text-muted-foreground">
        Registro não encontrado.
      </div>
    );
  }

  return (
    <div className="p-8 max-w-3xl mx-auto space-y-10">
      {/* Header */}
      <div className="flex items-center gap-3 border-b border-border/50 pb-6">
        <Button variant="ghost" size="icon" asChild className="-ml-2 shrink-0">
          <Link href={`/admin/students/${enrollmentId}/journal`}>
            <ArrowLeft className="h-5 w-5" />
          </Link>
        </Button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-primary shrink-0" />
            <h1 className="text-2xl font-serif font-bold tracking-tight capitalize truncate">{formattedDate}</h1>
          </div>
          <p className="text-muted-foreground text-sm mt-0.5">
            {progress?.studentName || "Aluno"} · Meu Caminho
          </p>
        </div>
        <Badge variant="outline" className="shrink-0 text-xs text-muted-foreground">Somente leitura</Badge>
      </div>

      {/* ─── Trades ─── */}
      <section className="space-y-4">
        <h2 className="font-serif text-xl font-semibold">
          Trades executados
          <span className="ml-2 text-sm font-normal text-muted-foreground">({day.trades.length})</span>
        </h2>
        {day.trades.length === 0 ? (
          <p className="text-sm text-muted-foreground italic py-4 text-center border-2 border-dashed border-border/40 rounded-xl">
            Nenhum trade registrado neste dia.
          </p>
        ) : (
          <div className="space-y-4">
            {day.trades.map((t, i) => (
              <TradeReadOnly key={t.id} trade={t} index={i} />
            ))}
          </div>
        )}
      </section>

      {/* ─── Performance Report ─── */}
      <section className="space-y-4">
        <h2 className="font-serif text-xl font-semibold flex items-center gap-2">
          <BarChart2 className="h-5 w-5 text-primary" />
          Relatório de performance
        </h2>
        <div className="bg-card border border-border/60 rounded-xl p-5 space-y-4 shadow-sm">
          {perfSrc ? (
            <div className="rounded-xl overflow-hidden border border-border/60">
              <PerformanceReportImage src={perfSrc} className="w-full object-contain max-h-[500px] bg-muted/20" />
            </div>
          ) : (
            <div className="flex items-center gap-2 py-8 text-muted-foreground justify-center border-2 border-dashed border-border/40 rounded-xl">
              <ImageIcon className="h-5 w-5" />
              <span className="text-sm">Sem imagem enviada</span>
            </div>
          )}
          {day.performanceText ? (
            <p className="text-sm text-muted-foreground whitespace-pre-wrap">{day.performanceText}</p>
          ) : (
            <p className="text-sm text-muted-foreground italic">Sem observações.</p>
          )}
        </div>
      </section>

      {/* ─── Reflection ─── */}
      <section className="space-y-4">
        <h2 className="font-serif text-xl font-semibold">Reflexão do dia</h2>
        <div className="grid gap-4">
          <div className={cn(
            "rounded-xl border-2 p-5 space-y-2",
            day.bestOfDay ? "border-emerald-300 bg-emerald-50/40" : "border-border/60 bg-card"
          )}>
            <p className="flex items-center gap-2 font-semibold text-sm text-muted-foreground">
              <Star className={cn("h-4 w-4", day.bestOfDay ? "text-emerald-600" : "")} />
              O que fez de <span className="text-emerald-700">melhor</span>
            </p>
            {day.bestOfDay ? (
              <p className="text-base whitespace-pre-wrap">{day.bestOfDay}</p>
            ) : (
              <p className="text-sm text-muted-foreground italic">Não preenchido.</p>
            )}
          </div>

          <div className={cn(
            "rounded-xl border-2 p-5 space-y-2",
            day.worstOfDay ? "border-rose-300 bg-rose-50/40" : "border-border/60 bg-card"
          )}>
            <p className="flex items-center gap-2 font-semibold text-sm text-muted-foreground">
              <AlertTriangle className={cn("h-4 w-4", day.worstOfDay ? "text-rose-600" : "")} />
              O que fez de <span className="text-rose-700">pior</span>
            </p>
            {day.worstOfDay ? (
              <p className="text-base whitespace-pre-wrap">{day.worstOfDay}</p>
            ) : (
              <p className="text-sm text-muted-foreground italic">Não preenchido.</p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
