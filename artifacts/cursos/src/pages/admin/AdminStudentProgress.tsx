import { useGetAdminEnrollmentProgress } from "@workspace/api-client-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  ArrowLeft, CheckCircle2, Circle, FileText, AlignLeft,
  CheckSquare, Lock, User, BookOpen, ChevronDown, ChevronRight, TrendingUp,
} from "lucide-react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { useState } from "react";

// ─── helpers ────────────────────────────────────────────────────────────────

type AnyMaterial = { id: number; title: string; type: string; content?: unknown };

function parseContent(content: unknown): any[] {
  if (!content) return [];
  if (typeof content === "string") {
    try { return JSON.parse(content); } catch { return []; }
  }
  if (Array.isArray(content)) return content;
  return [];
}

// ─── sub-components ─────────────────────────────────────────────────────────

function FormResponseView({
  material,
  response,
}: {
  material: AnyMaterial;
  response: Record<string, unknown> | undefined;
}) {
  const fields: { id: string; label: string }[] = parseContent(material.content);
  if (!response || fields.length === 0) return null;

  return (
    <div className="mt-3 space-y-2">
      {fields.map((field) => {
        const value = response[field.id];
        return (
          <div key={field.id} className="bg-white border border-border/40 rounded-lg px-3 py-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
              {field.label}
            </p>
            <p className="text-sm text-foreground whitespace-pre-wrap break-words">
              {value != null && value !== "" ? String(value) : (
                <span className="italic text-muted-foreground">Sem resposta</span>
              )}
            </p>
          </div>
        );
      })}
    </div>
  );
}

function ChecklistResponseView({
  material,
  checkedItems,
}: {
  material: AnyMaterial;
  checkedItems: string[] | undefined;
}) {
  const items: { id: string; label: string }[] = parseContent(material.content);
  if (items.length === 0) return null;

  const checked = new Set(checkedItems ?? []);

  return (
    <div className="mt-3 space-y-1.5">
      {items.map((item) => {
        const done = checked.has(item.id);
        return (
          <div
            key={item.id}
            className={cn(
              "flex items-center gap-2.5 px-3 py-2 rounded-lg border text-sm",
              done
                ? "bg-emerald-50/60 border-emerald-100 text-emerald-800"
                : "bg-muted/30 border-border/30 text-muted-foreground"
            )}
          >
            {done
              ? <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              : <Circle className="h-4 w-4 shrink-0" />}
            <span>{item.label}</span>
          </div>
        );
      })}
    </div>
  );
}

function MaterialRow({
  mat,
  done,
  formResponse,
  checklistResponse,
}: {
  mat: AnyMaterial;
  done: boolean;
  formResponse?: Record<string, unknown>;
  checklistResponse?: string[];
}) {
  const [open, setOpen] = useState(false);
  const hasResponse = mat.type === "form"
    ? formResponse != null
    : mat.type === "checklist"
      ? (checklistResponse?.length ?? 0) > 0
      : false;

  const getIcon = (type: string) => {
    if (type === "pdf") return <FileText className="h-4 w-4" />;
    if (type === "form") return <AlignLeft className="h-4 w-4" />;
    return <CheckSquare className="h-4 w-4" />;
  };

  return (
    <div
      className={cn(
        "rounded-lg border overflow-hidden transition-colors",
        done ? "bg-emerald-50/50 border-emerald-100" : "bg-background border-border/40"
      )}
    >
      {/* Row header */}
      <div
        className={cn(
          "flex items-center gap-3 px-3 py-2.5",
          (mat.type === "form" || mat.type === "checklist") && "cursor-pointer select-none"
        )}
        onClick={() => {
          if (mat.type === "form" || mat.type === "checklist") setOpen((v) => !v);
        }}
      >
        {done
          ? <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          : <Circle className="h-4 w-4 text-muted-foreground shrink-0" />}

        <div className="flex-1 min-w-0">
          <p className={cn(
            "text-sm font-medium truncate",
            done ? "text-emerald-800" : "text-foreground"
          )}>
            {mat.title}
          </p>
        </div>

        <span className={cn(
          "flex items-center gap-1 text-[10px] uppercase tracking-wider shrink-0",
          done ? "text-emerald-600" : "text-muted-foreground"
        )}>
          {getIcon(mat.type)} {mat.type}
        </span>

        {(mat.type === "form" || mat.type === "checklist") && (
          <span className="text-muted-foreground ml-1 shrink-0">
            {open
              ? <ChevronDown className="h-3.5 w-3.5" />
              : <ChevronRight className="h-3.5 w-3.5" />}
          </span>
        )}
      </div>

      {/* Expandable response */}
      {open && (mat.type === "form" || mat.type === "checklist") && (
        <div className="px-3 pb-3 border-t border-border/30 pt-3 bg-secondary/10">
          {!hasResponse && (
            <p className="text-sm italic text-muted-foreground">
              Aluno ainda não respondeu.
            </p>
          )}
          {mat.type === "form" && hasResponse && (
            <FormResponseView material={mat} response={formResponse} />
          )}
          {mat.type === "checklist" && hasResponse && (
            <ChecklistResponseView material={mat} checkedItems={checklistResponse} />
          )}
        </div>
      )}
    </div>
  );
}

// ─── main page ───────────────────────────────────────────────────────────────

export default function AdminStudentProgress({ params }: { params: { enrollmentId: string } }) {
  const enrollmentId = parseInt(params.enrollmentId);

  const { data, isLoading } = useGetAdminEnrollmentProgress(enrollmentId, {
    query: { enabled: !!enrollmentId },
  });

  if (isLoading) {
    return (
      <div className="p-8 space-y-6 max-w-4xl mx-auto">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-[500px] w-full rounded-xl" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="p-8 text-center text-muted-foreground">
        Matrícula não encontrada.
      </div>
    );
  }

  const totalMaterials = data.modules.reduce((s, m) => s + m.materials.length, 0);
  const completedCount = data.completedMaterialIds.length;

  // index responses by materialId for O(1) lookup
  const formByMaterial = Object.fromEntries(
    (data.formResponses ?? []).map((r) => [r.materialId, r.response as Record<string, unknown>])
  );
  const checklistByMaterial = Object.fromEntries(
    (data.checklistResponses ?? []).map((r) => [r.materialId, r.checkedItems as string[]])
  );

  return (
    <div className="p-8 max-w-4xl mx-auto space-y-8">
      {/* Header */}
      <div className="flex items-center gap-4 border-b border-border/50 pb-6">
        <Button variant="ghost" size="icon" asChild className="-ml-2">
          <Link href="/admin/students"><ArrowLeft className="h-5 w-5" /></Link>
        </Button>
        <div className="flex-1 min-w-0">
          <h1 className="text-3xl font-serif font-bold tracking-tight">Evolução do Aluno</h1>
          <p className="text-muted-foreground mt-1">Progresso detalhado por módulo e material.</p>
        </div>
        <Button variant="outline" size="sm" asChild className="gap-2 shrink-0">
          <Link href={`/admin/students/${enrollmentId}/journal`}>
            <TrendingUp className="h-4 w-4" />
            Meu Caminho
          </Link>
        </Button>
      </div>

      {/* Student & course info card */}
      <div className="bg-card border border-border/60 rounded-xl p-6 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
              <User className="h-5 w-5 text-primary" />
            </div>
            <div>
              <p className="font-semibold text-lg leading-tight">{data.studentName || "Aluno sem nome"}</p>
              <p className="text-sm text-muted-foreground">{data.studentEmail}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground shrink-0">
            <BookOpen className="h-4 w-4" />
            <span className="font-medium text-foreground">{data.courseTitle}</span>
          </div>
        </div>

        <div className="flex items-center justify-between text-sm text-muted-foreground mb-1">
          <span>Progresso geral</span>
          <span className="font-semibold text-foreground tabular-nums">
            {completedCount} / {totalMaterials} materiais concluídos
          </span>
        </div>
        <Progress value={data.progressPercent} className="h-3 rounded-full" />
        <div className="flex items-center justify-between">
          <span className="text-2xl font-bold text-primary">{data.progressPercent}%</span>
          {data.enrolledAt && (
            <span className="text-xs text-muted-foreground">
              Matriculado em {format(new Date(data.enrolledAt), "dd/MM/yyyy", { locale: ptBR })}
            </span>
          )}
        </div>
      </div>

      {/* Modules breakdown */}
      <div className="space-y-4">
        <h2 className="font-serif text-xl font-semibold">Conteúdo por módulo</h2>

        {data.modules.map((module, mIdx) => {
          const moduleMaterials = module.materials;
          const moduleCompleted = moduleMaterials.filter((mat) =>
            data.completedMaterialIds.includes(mat.id)
          ).length;
          const modulePercent = moduleMaterials.length > 0
            ? Math.round((moduleCompleted / moduleMaterials.length) * 100)
            : 0;
          const allDone = moduleCompleted === moduleMaterials.length && moduleMaterials.length > 0;

          return (
            <div key={module.id} className="bg-card border border-border/60 rounded-xl overflow-hidden shadow-sm">
              {/* Module header */}
              <div className={cn(
                "px-5 py-4 border-b border-border/40 flex items-center justify-between gap-4",
                allDone ? "bg-emerald-50/60" : "bg-secondary/20"
              )}>
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-xs font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded shrink-0">
                    Módulo {mIdx + 1}
                  </span>
                  <span className="font-serif font-semibold truncate">{module.title}</span>
                  {!module.isUnlocked && (
                    <Lock className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  )}
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                    {moduleCompleted}/{moduleMaterials.length}
                  </span>
                  {allDone ? (
                    <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200 text-xs">
                      Concluído
                    </Badge>
                  ) : moduleCompleted > 0 ? (
                    <Badge variant="outline" className="text-xs text-amber-600 border-amber-300 bg-amber-50">
                      Em progresso
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-xs text-muted-foreground">
                      Não iniciado
                    </Badge>
                  )}
                </div>
              </div>

              {/* Module progress bar */}
              <div className="px-5 pt-3 pb-1">
                <Progress value={modulePercent} className="h-1.5 rounded-full" />
              </div>

              {/* Materials list */}
              <div className="px-5 py-3 space-y-2">
                {moduleMaterials.length === 0 ? (
                  <p className="text-sm text-muted-foreground italic py-2">Nenhum material neste módulo.</p>
                ) : (
                  moduleMaterials.map((mat) => (
                    <MaterialRow
                      key={mat.id}
                      mat={mat}
                      done={data.completedMaterialIds.includes(mat.id)}
                      formResponse={mat.type === "form" ? formByMaterial[mat.id] : undefined}
                      checklistResponse={mat.type === "checklist" ? checklistByMaterial[mat.id] : undefined}
                    />
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
