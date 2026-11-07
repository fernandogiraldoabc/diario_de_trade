import {
  useConfirmComparisonResult,
  useExtractComparisonResult,
  useGetWeeklyComparison,
  getGetWeeklyComparisonQueryKey,
  useListComparisonStudents,
  getListComparisonStudentsQueryKey,
  useRequestComparisonUpload,
  useSaveComparisonChart,
  useSaveComparisonDay,
  useSaveComparisonReference,
  useSaveComparisonRisk,
  type ComparisonDay,
  type ComparisonExtraction,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle, ArrowLeft, ArrowRight, BarChart3, CalendarDays, Check, ChevronDown,
  FileImage, FileText, Maximize2, Minus, Plus, RefreshCw, Save, ShieldAlert,
  TrendingDown, TrendingUp, Upload, X,
} from "lucide-react";
import { useUserRole } from "@/hooks/use-user-role";
import { Link } from "wouter";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";

const shortDays = ["SEG", "TER", "QUA", "QUI", "SEX"];
const monthFmt = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
const dateFmt = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", timeZone: "UTC" });
const fullDateFmt = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function fromISO(value: string) {
  const [y, m, d] = value.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
function iso(date: Date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}
function mondayOf(input: Date) {
  const date = new Date(Date.UTC(input.getFullYear(), input.getMonth(), input.getDate()));
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date;
}
function shiftWeek(week: string, amount: number) {
  const date = fromISO(week);
  date.setUTCDate(date.getUTCDate() + amount * 7);
  return iso(date);
}
function formatMoney(value: number | null) {
  if (value === null) return "—";
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 2 }).format(value);
}
function valueText(value: number | null) {
  return value === null ? "—" : String(value);
}
function inputValue(value: number | null) {
  return value === null ? "" : String(value);
}
function numberOrNull(value: string) {
  if (!value.trim()) return null;
  const parsed = Number(value.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
}
function errorText(error: unknown) {
  if (error instanceof Error) return error.message;
  return "Não foi possível concluir. Tente novamente.";
}
function chartUrl(studentId: string, date: string, version: number) {
  return `/api/weekly-comparison/students/${encodeURIComponent(studentId)}/days/${encodeURIComponent(date)}/chart-file?v=${version}`;
}
function reportUrl(studentId: string, date: string) {
  return `/api/weekly-comparison/students/${encodeURIComponent(studentId)}/days/${encodeURIComponent(date)}/report-file`;
}

function IconButton({ label, onClick, children, disabled = false }: { label: string; onClick: () => void; children: ReactNode; disabled?: boolean }) {
  return <button type="button" aria-label={label} title={label} data-testid={`button-${label.toLowerCase().replaceAll(" ", "-")}`} disabled={disabled} onClick={onClick} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-card text-foreground transition-colors hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-50">{children}</button>;
}

function CountTable({ day }: { day: ComparisonDay }) {
  const rows = [
    { name: "Swings", tutor: day.reference.swings, analyst: day.analystSwings, trader: day.traderSwings },
    { name: "Scalps", tutor: day.reference.scalps, analyst: day.analystScalps, trader: day.traderScalps },
  ];
  return <div className="mt-4 overflow-hidden rounded-lg border border-border/80">
    <div className="grid grid-cols-[minmax(0,.62fr)_repeat(3,minmax(0,1fr))] bg-secondary/55 px-2 py-2 text-[9px] font-semibold uppercase tracking-[.06em] leading-tight text-muted-foreground sm:px-3 2xl:text-[8px]">
      <span aria-hidden="true" /><span className="break-words text-center">Tutor</span><span className="break-words text-center">Eu analista</span><span className="break-words text-center">Eu trader</span>
    </div>
    {rows.map((row) => <div key={row.name} className="grid grid-cols-[minmax(0,.62fr)_repeat(3,minmax(0,1fr))] items-center border-t border-border/70 px-2 py-3 text-xs sm:px-3 2xl:text-[11px]">
      <span className="font-medium">{row.name}</span>
      <span className="text-center font-mono text-primary">{valueText(row.tutor)}</span>
      <span className="text-center font-mono">{valueText(row.analyst)}</span>
      <span className="text-center font-mono">{valueText(row.trader)}</span>
    </div>)}
  </div>;
}

function DayCard({ day, index, onOpen, onChart, canViewChart }: { day: ComparisonDay; index: number; onOpen: () => void; onChart: () => void; canViewChart: boolean }) {
  const date = fromISO(day.date);
  const resultTone = day.result === null ? "text-muted-foreground" : day.result > 0 ? "text-emerald-700" : day.result < 0 ? "text-rose-700" : "text-foreground";
  return <article className="comparison-enter relative min-w-0 overflow-hidden rounded-xl border border-border/80 bg-card p-4 shadow-sm sm:p-5" style={{ animationDelay: `${index * 65}ms` }} data-testid={`card-comparison-day-${day.date}`}>
    <div className="absolute left-0 top-0 h-1 w-full bg-primary/70" />
    <div className="flex items-start justify-between gap-3">
      <button type="button" onClick={onOpen} data-testid={`button-open-day-${day.date}`} className="min-w-0 flex-1 text-left">
        <h2 className="text-sm font-bold tracking-[.2em] text-primary">{shortDays[index] ?? "DIA"}</h2>
        <p className="mt-1 text-xs text-muted-foreground">{dateFmt.format(date)}</p>
      </button>
      {day.hasChart && canViewChart ? <IconButton label="Abrir gráfico do aluno" onClick={onChart}><Maximize2 className="h-4 w-4" /></IconButton> : <button type="button" onClick={onOpen} className="flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground" data-testid={`button-detail-day-${day.date}`}><FileText className="h-4 w-4" /> Detalhes</button>}
    </div>
    <div className="mt-4 grid grid-cols-2 gap-2 2xl:grid-cols-1">
      <div className="rounded-lg bg-secondary/60 px-3 py-2.5">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Resultado total</p>
        <p className={`mt-1 font-mono text-base font-semibold ${resultTone}`} data-testid={`text-result-${day.date}`}>
          {day.result === null ? "—" : <span className="inline-flex items-center gap-1">{day.result > 0 ? <TrendingUp className="h-4 w-4" /> : day.result < 0 ? <TrendingDown className="h-4 w-4" /> : null}{formatMoney(day.result)}</span>}
        </p>
      </div>
      <div className="rounded-lg bg-sky-50 px-3 py-2.5 dark:bg-sky-950/35">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-sky-800/70 dark:text-sky-200/70">Potencial tutor</p>
        <p className="mt-1 font-mono text-sm font-semibold text-sky-800 dark:text-sky-200" data-testid={`text-potential-${day.date}`}>{formatMoney(day.reference.potential)}</p>
      </div>
    </div>
    <CountTable day={day} />
    <div className="mt-3 flex items-center justify-between gap-2">
      <span className="flex items-center gap-2 text-[11px] text-muted-foreground">{day.notes?.trim() && <span className="inline-flex items-center gap-1 text-primary"><FileText className="h-3 w-3" />Notas</span>}{canViewChart ? (day.hasChart ? "Gráfico do aluno" : "Sem gráfico anexado") : "Referência do tutor"}</span>
      <button type="button" onClick={onOpen} data-testid={`button-edit-day-${day.date}`} className="text-xs font-semibold text-primary underline-offset-4 hover:underline">Abrir dia <ArrowRight className="ml-1 inline h-3.5 w-3.5" /></button>
    </div>
  </article>;
}

function WeeklyDayDialog({ day, studentId, editablePersonal, editableReference, hasStudentTarget, onClose, onSaved, onOpenChart, onDirtyChange, onBusyChange }: {
  day: ComparisonDay; studentId: string; editablePersonal: boolean; editableReference: boolean; hasStudentTarget: boolean;
  onClose: () => void; onSaved: () => void; onOpenChart: () => void; onDirtyChange: (dirty: boolean) => void; onBusyChange: (busy: boolean) => void;
}) {
  const savePersonal = useSaveComparisonDay();
  const saveReference = useSaveComparisonReference();
  const extract = useExtractComparisonResult();
  const confirmResult = useConfirmComparisonResult();
  const requestUpload = useRequestComparisonUpload();
  const saveChart = useSaveComparisonChart();
  const [personal, setPersonal] = useState({ analystSwings: "", analystScalps: "", traderSwings: "", traderScalps: "", notes: "" });
  const [reference, setReference] = useState({ potential: "", swings: "", scalps: "" });
  const [manualResult, setManualResult] = useState("");
  const [savedResult, setSavedResult] = useState<number | null>(day.result);
  const [extraction, setExtraction] = useState<ComparisonExtraction | null>(null);
  const [reportDateConfirmed, setReportDateConfirmed] = useState(false);
  const [resultEdit, setResultEdit] = useState("");
  const [resultError, setResultError] = useState("");
  const [localError, setLocalError] = useState("");
  const [saveNotice, setSaveNotice] = useState("");
  const [chartBusy, setChartBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const original = useRef({ personal: "", reference: "" });
  const busy = savePersonal.isPending || saveReference.isPending || extract.isPending || confirmResult.isPending || chartBusy;
  const personalSignature = (v: typeof personal) => JSON.stringify(v);
  const referenceSignature = (v: typeof reference) => JSON.stringify(v);
  const personalDirty = personalSignature(personal) !== original.current.personal;
  const referenceDirty = referenceSignature(reference) !== original.current.reference;
  const resultDraftDirty = extraction !== null || manualResult.trim() !== "";
  const onDirtyChangeRef = useRef(onDirtyChange);
  const onBusyChangeRef = useRef(onBusyChange);
  onDirtyChangeRef.current = onDirtyChange;
  onBusyChangeRef.current = onBusyChange;
  const identity = `${studentId}:${day.date}`;
  const initializedIdentity = useRef("");
  const observedResult = useRef({ identity: "", value: day.result });

  useEffect(() => {
    const p = { analystSwings: inputValue(day.analystSwings), analystScalps: inputValue(day.analystScalps), traderSwings: inputValue(day.traderSwings), traderScalps: inputValue(day.traderScalps), notes: day.notes ?? "" };
    const r = { potential: inputValue(day.reference.potential), swings: inputValue(day.reference.swings), scalps: inputValue(day.reference.scalps) };
    if (initializedIdentity.current !== identity) {
      initializedIdentity.current = identity;
      setPersonal(p);
      setReference(r);
      setSavedResult(day.result);
      observedResult.current = { identity, value: day.result };
      original.current = { personal: personalSignature(p), reference: referenceSignature(r) };
      setExtraction(null);
      setResultError("");
      setLocalError("");
      setSaveNotice("");
      return;
    }
    setPersonal((current) => {
      if (personalSignature(current) !== original.current.personal) return current;
      original.current.personal = personalSignature(p);
      return p;
    });
    setReference((current) => {
      if (referenceSignature(current) !== original.current.reference) return current;
      original.current.reference = referenceSignature(r);
      return r;
    });
  }, [day, identity]);
  useEffect(() => {
    if (observedResult.current.identity !== identity || observedResult.current.value !== day.result) {
      observedResult.current = { identity, value: day.result };
      setSavedResult(day.result);
    }
  }, [identity, day.result]);
  useEffect(() => {
    onDirtyChangeRef.current((editablePersonal && personalDirty) || (editableReference && referenceDirty) || (editablePersonal && resultDraftDirty));
    return () => onDirtyChangeRef.current(false);
  }, [editablePersonal, editableReference, personalDirty, referenceDirty, resultDraftDirty]);
  useEffect(() => {
    onBusyChangeRef.current(busy);
    return () => onBusyChangeRef.current(false);
  }, [busy]);
  useEffect(() => {
    const beforeLeave = (event: BeforeUnloadEvent) => {
      if ((editablePersonal && personalDirty) || (editableReference && referenceDirty) || (editablePersonal && resultDraftDirty)) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", beforeLeave);
    return () => window.removeEventListener("beforeunload", beforeLeave);
  }, [editablePersonal, editableReference, personalDirty, referenceDirty, resultDraftDirty]);
  const askClose = () => {
    if (busy) return;
    if ((editablePersonal && personalDirty) || (editableReference && referenceDirty) || (editablePersonal && resultDraftDirty)) {
      if (!window.confirm("Há alterações não salvas. Fechar sem salvar?")) return;
    }
    onClose();
  };
  const saveMyAnalysis = () => {
    setLocalError("");
    savePersonal.mutate({ date: day.date, data: {
      analystSwings: numberOrNull(personal.analystSwings), analystScalps: numberOrNull(personal.analystScalps),
      traderSwings: numberOrNull(personal.traderSwings), traderScalps: numberOrNull(personal.traderScalps), notes: personal.notes,
    } }, { onSuccess: () => { original.current.personal = personalSignature(personal); setSaveNotice("Análise salva."); onSaved(); }, onError: (e) => setLocalError(errorText(e)) });
  };
  const saveTutorReference = () => {
    setLocalError("");
    saveReference.mutate({ date: day.date, data: {
      potential: numberOrNull(reference.potential), swings: numberOrNull(reference.swings), scalps: numberOrNull(reference.scalps),
    } }, { onSuccess: () => { original.current.reference = referenceSignature(reference); setSaveNotice("Referência salva."); onSaved(); }, onError: (e) => setLocalError(errorText(e)) });
  };
  const doExtract = () => {
    setResultError("");
    setExtraction(null);
    setReportDateConfirmed(false);
    extract.mutate({ date: day.date }, { onSuccess: (value) => { setExtraction(value); setResultEdit(String(value.value)); setResultError(""); }, onError: (e) => setResultError(errorText(e)) });
  };
  const confirmFinancialResult = (value: number, extractionId: string | null) => {
    if (extractionId && extraction?.requiresDateConfirmation && !reportDateConfirmed) {
      setResultError("Confirme a data do relatório antes de salvar.");
      return;
    }
    if (!extractionId && savedResult !== null && !window.confirm("Substituir o Resultado Total atual pelo valor manual informado?")) return;
    setResultError("");
    confirmResult.mutate({ date: day.date, data: { value, extractionId, dateConfirmed: !!extractionId && (!extraction?.requiresDateConfirmation || reportDateConfirmed) } }, {
      onSuccess: () => { setSavedResult(value); setSaveNotice("Resultado Total confirmado."); setExtraction(null); setManualResult(""); setResultEdit(""); onSaved(); },
      onError: (e) => setResultError(errorText(e)),
    });
  };
  const uploadChart = async (file?: File) => {
    if (!file) return;
    setLocalError("");
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(file.type)) { setLocalError("Use um arquivo JPEG, PNG ou WebP."); return; }
    if (file.size > 10 * 1024 * 1024) { setLocalError("O arquivo deve ter no máximo 10 MB."); return; }
    setChartBusy(true);
    try {
      const reservation = await requestUpload.mutateAsync({ data: { contentType: file.type as "image/jpeg" | "image/png" | "image/webp", size: file.size } });
      const upload = await fetch(reservation.uploadURL, { method: "PUT", headers: { "Content-Type": file.type }, body: file });
      if (!upload.ok) throw new Error("Não foi possível enviar o gráfico. Tente novamente.");
      await saveChart.mutateAsync({ date: day.date, data: { uploadId: reservation.uploadId } });
      setSaveNotice("Gráfico do aluno atualizado.");
      onSaved();
    } catch (error) { setLocalError(errorText(error)); }
    finally { setChartBusy(false); if (fileRef.current) fileRef.current.value = ""; }
  };

  const row = (label: string, key: "analystSwings" | "analystScalps" | "traderSwings" | "traderScalps") =>
    <label className="grid grid-cols-[1fr_92px] items-center gap-3 border-b border-border/70 py-3 last:border-b-0">
      <span className="text-sm">{label}</span>
      <input type="number" min="0" step="1" value={personal[key]} disabled={!editablePersonal || busy} onChange={(e) => { setSaveNotice(""); setLocalError(""); setPersonal({ ...personal, [key]: e.target.value }); }} className="h-10 rounded-lg border border-input bg-background px-3 text-right font-mono text-sm disabled:opacity-55" data-testid={`input-${key}`} />
    </label>;
  const refInput = (label: string, key: keyof typeof reference) =>
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-sky-900/80 dark:text-sky-100/80">{label}</span>
      <input type="number" min="0" step="any" value={reference[key]} disabled={!editableReference || busy} onChange={(e) => { setSaveNotice(""); setLocalError(""); setReference({ ...reference, [key]: e.target.value }); }} className="h-10 w-full rounded-lg border border-sky-200 bg-background px-3 font-mono text-sm disabled:opacity-55 dark:border-sky-900" data-testid={`input-reference-${key}`} />
    </label>;

  return <Dialog open onOpenChange={(open) => { if (!open) askClose(); }}>
    <DialogContent aria-labelledby="comparison-day-title" onInteractOutside={(event) => { if (busy) event.preventDefault(); }} className="comparison-scrollbar flex h-[100dvh] w-full max-w-3xl flex-col gap-0 overflow-y-auto rounded-none border-0 bg-background p-0 shadow-2xl sm:h-[min(92dvh,900px)] sm:rounded-2xl sm:border sm:border-border [&>button:last-child]:hidden">
      <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-border bg-background/95 px-5 py-4 backdrop-blur sm:px-7">
        <div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-primary">Comparativo diário</p><h2 id="comparison-day-title" className="mt-1 text-xl font-semibold capitalize">{fullDateFmt.format(fromISO(day.date))}</h2></div>
        <IconButton label="Fechar" onClick={askClose} disabled={busy}><X className="h-4 w-4" /></IconButton>
      </header>
      <div className="space-y-5 p-5 sm:p-7">
        {localError && <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/25 bg-destructive/5 p-3 text-sm text-destructive"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{localError}</div>}
        {saveNotice && <p role="status" className="rounded-lg border border-emerald-700/15 bg-emerald-700/5 px-3 py-2 text-sm font-medium text-emerald-800 dark:text-emerald-300">{saveNotice}</p>}
        <div className="grid gap-5 md:grid-cols-[1.05fr_.95fr]">
          <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3"><div><h3 className="font-semibold">Minha execução</h3><p className="mt-1 text-xs text-muted-foreground">Compare o plano com o que aconteceu.</p></div>{!editablePersonal && <span className="rounded-full bg-secondary px-2.5 py-1 text-[10px] font-semibold text-muted-foreground">Somente leitura</span>}</div>
            <div className="mt-3">{row("Swings · eu analista", "analystSwings")}{row("Scalps · eu analista", "analystScalps")}{row("Swings · eu trader", "traderSwings")}{row("Scalps · eu trader", "traderScalps")}</div>
            <label className="mt-4 block"><span className="mb-1.5 block text-xs font-semibold">Notas do dia</span><textarea value={personal.notes} disabled={!editablePersonal || busy} onChange={(e) => { setSaveNotice(""); setLocalError(""); setPersonal({ ...personal, notes: e.target.value }); }} rows={4} maxLength={10000} placeholder="O que você viu? Como executou?" className="w-full resize-y rounded-lg border border-input bg-background px-3 py-2.5 text-sm disabled:opacity-55" data-testid="input-comparison-notes" /></label>
            {editablePersonal && <button type="button" onClick={saveMyAnalysis} disabled={busy || !personalDirty} className="mt-4 inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50" data-testid="button-save-personal"><Save className="h-4 w-4" />{savePersonal.isPending ? "Salvando…" : "Salvar análise"}</button>}
          </section>
          <section className="rounded-xl border border-sky-200 bg-sky-50/70 p-4 dark:border-sky-900 dark:bg-sky-950/20 sm:p-5">
            <div className="flex items-center justify-between gap-2"><div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-sky-800 dark:text-sky-200">Referência compartilhada</p><h3 className="mt-1 font-semibold">O que o tutor viu</h3></div>{!editableReference && <span className="rounded-full bg-card px-2.5 py-1 text-[10px] font-semibold text-muted-foreground">Somente leitura</span>}</div>
            <div className="mt-4 grid grid-cols-2 gap-3">{refInput("Potencial (R$)", "potential")}{refInput("Swings", "swings")}{refInput("Scalps", "scalps")}</div>
            {editableReference && <button type="button" onClick={saveTutorReference} disabled={busy || !referenceDirty} className="mt-4 inline-flex h-10 items-center gap-2 rounded-lg border border-sky-300 bg-card px-4 text-sm font-semibold text-sky-900 disabled:opacity-50 dark:border-sky-800 dark:text-sky-100" data-testid="button-save-reference"><Save className="h-4 w-4" />{saveReference.isPending ? "Salvando…" : "Salvar referência"}</button>}
          </section>
        </div>
        <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3"><div><div className="flex items-center gap-2"><BarChart3 className="h-4 w-4 text-primary" /><h3 className="font-semibold">Gráfico do aluno</h3></div><p className="mt-1 text-xs text-muted-foreground">O registro visual da sua leitura de mercado.</p></div>{!editablePersonal && hasStudentTarget && <span className="rounded-full bg-secondary px-2.5 py-1 text-[10px] font-semibold text-muted-foreground">Somente leitura</span>}</div>
          {!hasStudentTarget ? <p className="mt-3 text-sm text-muted-foreground">Selecione um aluno para consultar o gráfico individual.</p> : day.hasChart ? <button type="button" onClick={onOpenChart} className="mt-3 flex w-full items-center justify-between rounded-lg border border-border bg-background px-3 py-3 text-left text-sm hover:bg-secondary" data-testid="button-view-chart"><span className="flex items-center gap-2"><FileImage className="h-4 w-4 text-primary" />Ver gráfico em tela cheia</span><Maximize2 className="h-4 w-4" /></button> : <p className="mt-3 text-xs text-muted-foreground">Ainda não há gráfico do aluno para este dia.</p>}
          {editablePersonal && <><input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" disabled={busy} onChange={(e) => void uploadChart(e.target.files?.[0])} data-testid="input-chart-file" /><button type="button" onClick={() => fileRef.current?.click()} disabled={busy} className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-dashed border-primary/50 bg-background px-4 text-sm font-semibold text-primary hover:bg-primary/5 disabled:opacity-50" data-testid="button-replace-chart"><Upload className="h-4 w-4" />{chartBusy ? "Enviando gráfico…" : day.hasChart ? "Substituir gráfico do aluno" : "Enviar gráfico do aluno"}</button><p className="mt-1.5 text-center text-[10px] text-muted-foreground">JPEG, PNG ou WebP · até 10 MB</p></>}
        </section>
        <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-muted-foreground">Resultado financeiro</p><h3 className="mt-1 font-semibold">Resultado Total</h3></div>
          {day.hasPerformanceReport ? <a href={reportUrl(studentId, day.date)} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-xs font-semibold hover:bg-secondary" data-testid="link-view-report"><FileText className="h-4 w-4" />Ver relatório original</a> : editablePersonal ? <Link href={`/meu-caminho/${day.date}`} className="inline-flex h-9 items-center gap-2 rounded-lg border border-primary/25 bg-primary/5 px-3 text-xs font-semibold text-primary hover:bg-primary/10" data-testid="link-upload-report"><Upload className="h-4 w-4" />Adicionar relatório em Meu Caminho</Link> : <span className="text-xs text-muted-foreground">Sem relatório</span>}
          </div>
          <div className="mt-3 flex items-center gap-3 rounded-lg bg-secondary/60 px-3 py-2.5"><span className="text-xs font-semibold text-muted-foreground">Resultado Total</span><span className={`font-mono text-sm font-semibold ${savedResult === null ? "text-muted-foreground" : savedResult > 0 ? "text-emerald-700" : savedResult < 0 ? "text-rose-700" : "text-foreground"}`}>{formatMoney(savedResult)}</span>{!editablePersonal && <span className="ml-auto text-[10px] text-muted-foreground">Somente leitura</span>}</div>
          {day.reportChanged && <div role="alert" className="mt-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100"><ShieldAlert className="h-4 w-4 shrink-0" />O relatório foi substituído desde a última confirmação. Revise e confirme novamente o resultado.</div>}
          {day.resultSource === "manual" && <p className="mt-2 text-xs font-medium text-muted-foreground">Resultado informado manualmente</p>}
          {day.resultSource === "print" && <p className="mt-2 text-xs font-medium text-muted-foreground">Resultado confirmado a partir do relatório</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            {editablePersonal && <button type="button" onClick={doExtract} disabled={busy} className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50" data-testid="button-extract-result"><RefreshCw className={`h-4 w-4 ${extract.isPending ? "animate-spin" : ""}`} />{extract.isPending ? "Lendo relatório…" : "Ler resultado do relatório"}</button>}
          </div>
          {resultError && <p role="alert" className="mt-3 text-sm text-destructive">{resultError}</p>}
          {extraction && <div className="mt-4 rounded-lg border border-primary/20 bg-primary/5 p-4" data-testid="panel-extraction-preview">
            <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold">Prévia de extração · {extraction.label}</p><span className="text-xs text-muted-foreground">Confirme para salvar</span></div>
            {extraction.date !== day.date && <p role="alert" className="mt-2 text-sm text-destructive">A data lida ({extraction.date}) não corresponde a este dia. Não é possível confirmar esta extração.</p>}
            {extraction.requiresDateConfirmation ? <div role="alert" className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
              <p>Não foi possível identificar a data no print. Antes de concluir, confirme que este relatório contém somente o resultado de {day.date.split("-").reverse().join("/")}.</p>
              <label className="mt-3 flex cursor-pointer items-start gap-2 font-medium"><input type="checkbox" checked={reportDateConfirmed} disabled={busy} onChange={(event) => setReportDateConfirmed(event.target.checked)} className="mt-1" data-testid="checkbox-confirm-report-date" />Confirmo que o relatório é exclusivamente de {day.date.split("-").reverse().join("/")}.</label>
            </div> : <p className="mt-2 text-xs text-muted-foreground">Data identificada no relatório: {extraction.date.split("-").reverse().join("/")}</p>}
            <label className="mt-3 block max-w-xs"><span className="mb-1 block text-xs font-medium">Resultado Total (R$)</span><input type="number" step="0.01" value={resultEdit} disabled={busy} onChange={(e) => setResultEdit(e.target.value)} className="h-10 w-full rounded-lg border border-input bg-background px-3 font-mono disabled:opacity-50" data-testid="input-extracted-result" /></label>
            <div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={() => { const n = Number(resultEdit.replace(",", ".")); if (!resultEdit.trim() || !Number.isFinite(n)) { setResultError("Informe um valor válido."); return; } confirmFinancialResult(n, extraction.extractionId); }} disabled={busy || extraction.date !== day.date} className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50" data-testid="button-confirm-extraction"><Check className="h-4 w-4" />{confirmResult.isPending ? "Confirmando…" : day.result !== null ? "Confirmar / substituir resultado" : "Confirmar resultado"}</button><button type="button" disabled={busy} onClick={() => { setExtraction(null); setResultError(""); }} className="h-10 rounded-lg px-3 text-sm font-medium text-muted-foreground hover:bg-secondary disabled:opacity-50" data-testid="button-discard-extraction">Descartar prévia</button></div>
          </div>}
          {editablePersonal && (!day.hasPerformanceReport || !!resultError) && !extraction && <div className="mt-4 border-t border-border pt-4"><p className="text-sm font-semibold">Sem relatório legível?</p><p className="mt-1 text-xs text-muted-foreground">Você pode informar o Resultado Total manualmente. Este valor ficará identificado como manual.</p><div className="mt-3 flex flex-wrap gap-2"><input type="number" step="0.01" value={manualResult} disabled={busy} onChange={(e) => setManualResult(e.target.value)} placeholder="0,00" className="h-10 w-40 rounded-lg border border-input bg-background px-3 font-mono disabled:opacity-50" data-testid="input-manual-result" /><button type="button" onClick={() => { const n = Number(manualResult.replace(",", ".")); if (!manualResult.trim() || !Number.isFinite(n)) { setResultError("Informe um valor válido."); return; } confirmFinancialResult(n, null); }} disabled={busy} className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-card px-4 text-sm font-semibold hover:bg-secondary disabled:opacity-50" data-testid="button-confirm-manual-result">{confirmResult.isPending ? "Salvando…" : savedResult !== null ? "Substituir resultado manualmente" : "Salvar resultado manual"} </button></div></div>}
          {day.hasPerformanceReport && !extraction && <p className="mt-3 text-xs text-muted-foreground">O valor não é salvo automaticamente. Confira a prévia e confirme para registrar.</p>}
        </section>
      </div>
    </DialogContent>
  </Dialog>;
}

function ChartViewer({ studentId, day, version, onClose, onReplace, editable }: { studentId: string; day: ComparisonDay; version: number; onClose: () => void; onReplace: () => void; editable: boolean }) {
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
  <DialogContent aria-label="Visualização do gráfico do aluno" onInteractOutside={(event) => event.preventDefault()} className="!fixed !left-0 !top-0 z-[70] !m-0 flex !h-[100dvh] !max-h-none !w-screen !max-w-none !translate-x-0 !translate-y-0 flex-col gap-0 overflow-hidden rounded-none border-0 bg-[#1e211f] p-0 text-[#f5f2eb] shadow-none [&>button:last-child]:hidden">
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-white/10 px-3 sm:px-5">
      <div className="min-w-0"><p className="truncate text-sm font-semibold capitalize">{fullDateFmt.format(fromISO(day.date))}</p><p className="text-[10px] uppercase tracking-[.16em] text-white/55">Gráfico do aluno</p></div>
      <div className="flex items-center gap-2">
        <IconButton label="Diminuir zoom" onClick={() => setZoom((z) => Math.max(.5, z - .25))}><Minus className="h-4 w-4" /></IconButton>
        <span className="w-12 text-center font-mono text-xs">{Math.round(zoom * 100)}%</span>
        <IconButton label="Aumentar zoom" onClick={() => setZoom((z) => Math.min(3, z + .25))}><Plus className="h-4 w-4" /></IconButton>
        {editable && <button type="button" onClick={onReplace} className="ml-1 inline-flex h-9 items-center gap-2 rounded-lg border border-white/20 px-3 text-xs font-semibold hover:bg-white/10" data-testid="button-replace-chart-fullscreen"><Upload className="h-4 w-4" /><span className="hidden sm:inline">Substituir</span></button>}
        <button type="button" onClick={onClose} aria-label="Fechar gráfico" data-testid="button-close-chart" className="ml-1 inline-flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20"><X className="h-4 w-4" /></button>
      </div>
    </header>
    <div className="flex min-h-0 flex-1 cursor-grab items-center justify-center overflow-hidden active:cursor-grabbing" onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y }; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={(e) => { if (drag.current) setOffset({ x: drag.current.ox + e.clientX - drag.current.x, y: drag.current.oy + e.clientY - drag.current.y }); }} onPointerUp={() => { drag.current = null; }}>
      <img src={chartUrl(studentId, day.date, version)} alt={`Gráfico do aluno de ${day.date}`} draggable={false} className="max-h-full max-w-full select-none object-contain" style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})` }} data-testid={`img-chart-${day.date}`} />
    </div>
    <div className="shrink-0 pb-[env(safe-area-inset-bottom)] pt-2 text-center text-[10px] text-white/55">Arraste para mover · use os controles para ampliar</div>
  </DialogContent>
  </Dialog>;
}

export default function ComparativoSemanal() {
  const { data: role } = useUserRole();
  const staff = role === "admin" || role === "tutor";
  const studentsQuery = useListComparisonStudents({ query: { enabled: staff, queryKey: getListComparisonStudentsQueryKey() } });
  const [selectedStudent, setSelectedStudent] = useState("");
  const [weekStart, setWeekStart] = useState(() => iso(mondayOf(new Date())));
  const [risk, setRisk] = useState("");
  const [riskSaved, setRiskSaved] = useState("");
  const [riskError, setRiskError] = useState("");
  const [riskNotice, setRiskNotice] = useState("");
  const [detailDirty, setDetailDirty] = useState(false);
  const [detailBusy, setDetailBusy] = useState(false);
  const [activeDayDate, setActiveDayDate] = useState<string | null>(null);
  const [chartDayDate, setChartDayDate] = useState<string | null>(null);
  const [chartVersion, setChartVersion] = useState(0);
  const queryClient = useQueryClient();
  const riskIdentity = useRef("");
  const studentId = staff ? selectedStudent : undefined;
  const params = useMemo(() => ({ weekStart, ...(studentId ? { studentId } : {}) }), [weekStart, studentId]);
  const comparison = useGetWeeklyComparison(params, { query: { enabled: role !== undefined, queryKey: getGetWeeklyComparisonQueryKey(params), refetchInterval: 30000 } });
  const saveRisk = useSaveComparisonRisk();
  const data = comparison.data;
  const days = useMemo(() => data?.days ?? [], [data?.days]);
  const riskDirty = data?.canEditPersonal === true && risk !== riskSaved;
  const activeDay = activeDayDate ? days.find((day) => day.date === activeDayDate) ?? null : null;
  const chartDay = chartDayDate ? days.find((day) => day.date === chartDayDate) ?? null : null;
  const hasStudentTarget = !staff || !!selectedStudent;
  const anyUnsaved = riskDirty || detailDirty;

  useEffect(() => {
    if (data) {
      const current = inputValue(data.risk);
      const identity = `${data.weekStart}:${data.studentId}`;
      if (riskIdentity.current !== identity) {
        riskIdentity.current = identity;
        setRisk(current);
        setRiskSaved(current);
        setRiskError("");
        setRiskNotice("");
      } else if (risk === riskSaved) {
        setRisk(current);
        setRiskSaved(current);
      }
    }
  }, [data?.weekStart, data?.studentId, data?.risk]);
  useEffect(() => {
    const beforeLeave = (event: BeforeUnloadEvent) => {
      if (anyUnsaved || detailBusy || saveRisk.isPending) { event.preventDefault(); event.returnValue = ""; }
    };
    window.addEventListener("beforeunload", beforeLeave);
    return () => window.removeEventListener("beforeunload", beforeLeave);
  }, [anyUnsaved, detailBusy, saveRisk.isPending]);
  useEffect(() => {
    const guardInternalNavigation = (event: MouseEvent) => {
      if (detailBusy || saveRisk.isPending) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      if (!anyUnsaved) return;
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      const logout = target?.closest("button")?.textContent?.trim() === "Sair";
      if (anchor?.target === "_blank") return;
      if (!anchor && !logout) return;
      if (anchor) {
        try {
          if (new URL(anchor.href, window.location.href).origin !== window.location.origin) return;
        } catch { return; }
      }
      const message = riskDirty && detailDirty
        ? "Há alterações não salvas no risco e neste dia. Sair sem salvar?"
        : riskDirty ? "O risco semanal não foi salvo. Sair mesmo assim?" : "Há alterações não salvas neste dia. Sair mesmo assim?";
      if (!window.confirm(message)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      setRiskSaved(risk);
      setDetailDirty(false);
    };
    document.addEventListener("click", guardInternalNavigation, true);
    return () => document.removeEventListener("click", guardInternalNavigation, true);
  }, [anyUnsaved, riskDirty, detailDirty, risk, detailBusy, saveRisk.isPending]);
  const safeWeekChange = (next: string) => {
    if (detailBusy || saveRisk.isPending) return;
    if (anyUnsaved && !window.confirm("Há alterações não salvas. Descartar antes de trocar a semana?")) return;
    setRiskSaved(risk);
    setDetailDirty(false);
    setWeekStart(next);
  };
  const saveRiskValue = () => {
    if (!data || !data.canEditPersonal) return;
    const value = numberOrNull(risk);
    if (risk.trim() && (value === null || value <= 0)) { setRiskError("O risco deve ser um valor maior que zero."); return; }
    setRiskError("");
    saveRisk.mutate({ weekStart, data: { risk: value } }, {
      onSuccess: () => {
        setRiskSaved(inputValue(value));
        setRiskNotice("Risco semanal salvo.");
        void queryClient.invalidateQueries({ queryKey: getGetWeeklyComparisonQueryKey(params) });
      },
      onError: (e) => setRiskError(errorText(e)),
    });
  };
  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: getGetWeeklyComparisonQueryKey(params) });
  }, [queryClient, params]);
  const selectStudent = (value: string) => {
    if (detailBusy || saveRisk.isPending) return;
    if (anyUnsaved && !window.confirm("Há alterações não salvas. Descartar e trocar o aluno?")) return;
    setRiskSaved(risk);
    setSelectedStudent(value);
    setActiveDayDate(null);
    setChartDayDate(null);
    setDetailDirty(false);
  };
  const weekEnd = iso(new Date(fromISO(weekStart).setUTCDate(fromISO(weekStart).getUTCDate() + 4)));
  const rangeLabel = (() => {
    const a = fromISO(weekStart), b = fromISO(weekEnd);
    if (a.getUTCFullYear() !== b.getUTCFullYear()) {
      return `${dateFmt.format(a)} ${a.getUTCFullYear()} – ${dateFmt.format(b)} ${b.getUTCFullYear()}`;
    }
    return a.getUTCMonth() === b.getUTCMonth()
      ? `${a.getUTCDate()}–${b.getUTCDate()} de ${monthFmt.format(a)}`
      : `${dateFmt.format(a)} – ${dateFmt.format(b)} de ${a.getUTCFullYear()}`;
  })();
  const openChart = (day: ComparisonDay) => { setChartVersion((v) => v + 1); setChartDayDate(day.date); };
  const onDialogSaved = () => { refresh(); setChartVersion((v) => v + 1); };

  return <main className="min-h-[100dvh] bg-background px-4 pb-12 pt-6 sm:px-7 lg:px-10">
    <div className="mx-auto max-w-[1480px]">
      <div className="comparison-enter flex flex-col justify-between gap-4 border-b border-border/80 pb-4 xl:flex-row xl:items-start">
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-[.22em] text-primary">Rotina de consistência</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-[2.5rem]">Comparativo semanal</h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">Coloque lado a lado o que o tutor enxergou, o que você planejou e o que executou.</p>
        </div>
        <div className="flex w-[29rem] max-w-full shrink-0 flex-col gap-2">
          {!staff && data?.canEditPersonal && <section className="rounded-xl border border-primary/20 bg-primary/5 px-3 py-2.5" aria-label="Risco semanal">
            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-[9rem] flex-1"><label htmlFor="weekly-risk" className="text-xs font-semibold">Seu risco por operação (R)</label><p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">Defina uma referência pessoal para manter a disciplina nesta semana.</p></div>
              <div className="flex shrink-0 items-center gap-2"><div className="relative"><span className="absolute left-2 top-2.5 text-xs text-muted-foreground">R$</span><input id="weekly-risk" type="number" min="0.01" step="0.01" value={risk} disabled={saveRisk.isPending} onChange={(e) => { setRisk(e.target.value); setRiskNotice(""); }} className="h-9 w-20 rounded-lg border border-input bg-card pl-7 pr-1 font-mono text-xs disabled:opacity-55" data-testid="input-weekly-risk" /></div><button type="button" onClick={saveRiskValue} disabled={saveRisk.isPending || !riskDirty} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-50" data-testid="button-save-risk"><Save className="h-3.5 w-3.5" />{saveRisk.isPending ? "Salvando…" : "Salvar"}</button></div>
            </div>
            {riskError && <p role="alert" className="mt-1.5 text-xs text-destructive">{riskError}</p>}
            {riskNotice && <p role="status" className="mt-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-300">{riskNotice}</p>}
          </section>}
          {staff && <label className="relative min-w-[220px] flex-1 sm:flex-none"><span className="sr-only">Selecionar aluno para visualizar</span><select value={selectedStudent} onChange={(e) => selectStudent(e.target.value)} disabled={studentsQuery.isLoading || saveRisk.isPending || detailBusy} className="h-10 w-full appearance-none rounded-lg border border-input bg-card pl-3 pr-9 text-sm font-medium disabled:opacity-55" data-testid="select-comparison-student"><option value="">Referência semanal · sem aluno</option>{(studentsQuery.data ?? []).map((student) => <option key={student.id} value={student.id}>{student.name}</option>)}</select><ChevronDown className="pointer-events-none absolute right-3 top-3 h-4 w-4 text-muted-foreground" /></label>}
          <div className="flex flex-wrap items-center gap-2">
          <div className="grid h-10 w-[22rem] max-w-full shrink-0 grid-cols-[2.25rem_minmax(0,1fr)_2.25rem] items-center gap-1 rounded-lg border border-border bg-card p-1" data-testid="week-navigation">
            <IconButton label="Semana anterior" disabled={saveRisk.isPending || detailBusy} onClick={() => safeWeekChange(shiftWeek(weekStart, -1))}><ArrowLeft className="h-4 w-4" /></IconButton>
            <label className="relative flex h-8 min-w-0 items-center justify-center gap-2 px-1 text-center text-[11px] font-semibold capitalize leading-tight sm:text-xs" title={rangeLabel}>
              <CalendarDays className="h-4 w-4 shrink-0 text-primary" /><span className="min-w-0">{rangeLabel}</span>
              <input aria-label="Escolher semana" type="date" disabled={saveRisk.isPending || detailBusy} value={weekStart} onChange={(e) => { if (e.target.value) { const [year, month, day] = e.target.value.split("-").map(Number); safeWeekChange(iso(mondayOf(new Date(year, month - 1, day)))); } }} className="absolute inset-0 cursor-pointer opacity-0 disabled:cursor-not-allowed" data-testid="input-week-picker" />
            </label>
            <IconButton label="Próxima semana" disabled={saveRisk.isPending || detailBusy} onClick={() => safeWeekChange(shiftWeek(weekStart, 1))}><ArrowRight className="h-4 w-4" /></IconButton>
          </div>
          <button type="button" disabled={saveRisk.isPending || detailBusy} onClick={() => safeWeekChange(iso(mondayOf(new Date())))} className="h-10 rounded-lg border border-border bg-card px-3 text-xs font-semibold hover:bg-secondary disabled:opacity-50" data-testid="button-current-week">Esta semana</button>
          </div>
        </div>
      </div>

      {staff && studentsQuery.isError && <div role="alert" className="mt-5 flex items-center justify-between rounded-xl border border-destructive/25 bg-destructive/5 p-4 text-sm text-destructive"><span>Não foi possível carregar a lista de alunos.</span><button type="button" onClick={() => void studentsQuery.refetch()} className="font-semibold underline">Tentar novamente</button></div>}
      {staff && selectedStudent && data && <p className="mt-4 text-xs text-muted-foreground">Risco semanal informado pelo aluno: <strong className="font-mono text-foreground">{formatMoney(data.risk)}</strong></p>}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
        <div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-muted-foreground">Semana de negociação</p><p className="mt-1 text-sm font-medium capitalize">{rangeLabel}</p></div>
        <p className="text-xs text-muted-foreground">Atualização automática a cada 30 segundos</p>
      </div>

      {comparison.isLoading ? <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">{Array.from({ length: 5 }, (_, i) => <div key={i} className="h-[310px] animate-pulse rounded-xl border border-border bg-card p-5"><div className="h-4 w-20 rounded bg-secondary" /><div className="mt-4 h-6 w-36 rounded bg-secondary" /><div className="mt-8 h-16 rounded bg-secondary" /><div className="mt-4 h-28 rounded bg-secondary" /></div>)}</div>
        : comparison.isError ? <div role="alert" className="mt-5 rounded-xl border border-destructive/25 bg-destructive/5 p-8 text-center"><AlertCircle className="mx-auto h-6 w-6 text-destructive" /><h2 className="mt-3 font-semibold">Não foi possível carregar esta semana</h2><p className="mt-1 text-sm text-muted-foreground">{errorText(comparison.error)}</p><button type="button" onClick={() => void comparison.refetch()} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground" data-testid="button-retry-comparison"><RefreshCw className="h-4 w-4" />Tentar novamente</button></div>
        : days.length === 0 ? <div className="mt-5 rounded-xl border border-dashed border-border bg-card px-6 py-14 text-center"><CalendarDays className="mx-auto h-6 w-6 text-muted-foreground" /><h2 className="mt-3 font-semibold">Ainda não há dias nesta semana</h2><p className="mt-1 text-sm text-muted-foreground">Assim que houver registros, eles aparecerão aqui.</p></div>
        : <div className="mt-5 grid min-w-0 gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">{days.map((day, i) => <DayCard key={day.date} day={day} index={i} canViewChart={hasStudentTarget} onOpen={() => setActiveDayDate(day.date)} onChart={() => openChart(day)} />)}</div>}
      <footer className="mt-8 flex flex-col gap-2 border-t border-border/70 pt-4 text-[11px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
        <span>Um registro fiel vale mais que um resultado isolado.</span>
        <Link href="/analista-operador" className="font-semibold text-primary hover:underline" data-testid="link-analyst-operator">Abrir Analista x Operador <ArrowRight className="ml-1 inline h-3 w-3" /></Link>
      </footer>
    </div>
    {activeDay && data && <WeeklyDayDialog key={`${activeDay.date}-${data.studentId}`} day={activeDay} studentId={data.studentId} editablePersonal={data.canEditPersonal} editableReference={data.canEditReference} hasStudentTarget={hasStudentTarget} onClose={() => setActiveDayDate(null)} onSaved={onDialogSaved} onOpenChart={() => openChart(activeDay)} onDirtyChange={setDetailDirty} onBusyChange={setDetailBusy} />}
    {chartDay && data && hasStudentTarget && <ChartViewer studentId={data.studentId} day={chartDay} version={chartVersion} editable={data.canEditPersonal} onClose={() => setChartDayDate(null)} onReplace={() => { setChartDayDate(null); setActiveDayDate(chartDay.date); }} />}
  </main>;
}
