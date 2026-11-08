import { useEffect, useMemo, useState } from "react";
import { useIsMutating } from "@tanstack/react-query";
import { Link } from "wouter";
import {
  useGetRtCatalog, getGetRtCatalogQueryKey,
  useListRtEntries, getListRtEntriesQueryKey,
  useListComparisonStudents, getListComparisonStudentsQueryKey,
} from "@workspace/api-client-react";
import { useAuth } from "@workspace/replit-auth-web";
import { Activity, AlertCircle, Eye, FolderCog, NotebookPen, RefreshCw, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useUserRole } from "@/hooks/use-user-role";
import { DateBar } from "@/components/tempo-real/DateBar";
import { EntryComposer } from "@/components/tempo-real/EntryComposer";
import { EntriesList } from "@/components/tempo-real/EntriesList";
import { errorMessage, isIsoDate, saoPauloToday, useUnsavedGuard } from "@/lib/tempo-real";

function readStored(key: string) {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
function writeStored(key: string, value: string) {
  try { window.localStorage.setItem(key, value); } catch { /* storage unavailable */ }
}

export default function TempoReal() {
  const { user } = useAuth();
  if (!user) return <Skeleton className="m-6 h-48 max-w-6xl" />;
  return <TempoRealContent key={user.id} uid={user.id} />;
}

function TempoRealContent({ uid }: { uid: string }) {
  const { data: role, isLoading: roleLoading } = useUserRole();
  const staff = role === "admin" || role === "tutor";

  const [date, setDate] = useState(() => {
    const stored = readStored(`rt-date:${uid}`);
    return isIsoDate(stored) ? stored : saoPauloToday();
  });
  const [studentId, setStudentId] = useState(() => readStored(`rt-student:${uid}`) ?? "");
  const [composerDirty, setComposerDirty] = useState(false);

  useEffect(() => { writeStored(`rt-date:${uid}`, date); }, [uid, date]);
  useEffect(() => {
    if (studentId) writeStored(`rt-student:${uid}`, studentId);
    else { try { window.localStorage.removeItem(`rt-student:${uid}`); } catch { /* storage unavailable */ } }
  }, [uid, studentId]);

  const savingEntries = useIsMutating({ mutationKey: ["createRtEntry"] }) + useIsMutating({ mutationKey: ["deleteRtEntry"] }) > 0;
  useUnsavedGuard(composerDirty, "O registro em preenchimento não foi salvo. Sair mesmo assim?", savingEntries);

  const changeDate = (next: string) => {
    if (next === date || !isIsoDate(next)) return;
    if (savingEntries) { window.alert("Aguarde o salvamento terminar antes de trocar de data."); return; }
    if (composerDirty && !window.confirm("O registro em preenchimento será descartado ao trocar de data. Continuar?")) return;
    setComposerDirty(false);
    setDate(next);
  };

  const catalog = useGetRtCatalog({ query: { queryKey: getGetRtCatalogQueryKey(), refetchInterval: 60_000 } });
  const students = useListComparisonStudents({ query: { enabled: staff, queryKey: getListComparisonStudentsQueryKey() } });
  const studentList = useMemo(() => [...(students.data ?? [])].sort((a, b) => a.name.localeCompare(b.name)), [students.data]);
  useEffect(() => {
    if (students.data && studentId && !students.data.some((s) => s.id === studentId)) setStudentId("");
  }, [students.data, studentId]);

  const params = staff ? { date, studentId } : { date };
  const entriesEnabled = !roleLoading && (!staff || !!studentId);
  const entries = useListRtEntries(params, {
    query: { enabled: entriesEnabled, queryKey: getListRtEntriesQueryKey(params), refetchInterval: 30_000 },
  });

  const selectedStudent = studentList.find((s) => s.id === studentId);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:py-8 comparison-enter">
      <header className="mb-6 flex flex-col gap-4 border-b border-border pb-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
              <Activity className="h-3.5 w-3.5" /> Pregão
            </p>
            <h1 className="text-3xl font-bold sm:text-4xl">Tempo real</h1>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">
              {staff ? "Consulte o que cada aluno observou durante o pregão. Somente leitura." : "Registre o que o preço mostra, quando mostra. Cada ocorrência fica com seu horário."}
            </p>
          </div>
          {staff && (
            <Button asChild variant="outline" size="sm" data-testid="link-rt-manage">
              <Link href="/tempo-real/gerenciar"><FolderCog className="mr-1.5 h-4 w-4" /> Gerenciar eventos</Link>
            </Button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {staff && (
            <Select value={studentId || undefined} onValueChange={setStudentId} disabled={students.isLoading}>
              <SelectTrigger className="h-9 w-full sm:w-64" data-testid="select-rt-student" aria-label="Aluno">
                <Users className="mr-2 h-4 w-4 text-muted-foreground" />
                <SelectValue placeholder={students.isLoading ? "Carregando alunos..." : "Selecione um aluno"} />
              </SelectTrigger>
              <SelectContent>
                {studentList.map((s) => (
                  <SelectItem key={s.id} value={s.id}>{s.name}<span className="ml-2 text-xs text-muted-foreground">{s.email}</span></SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <DateBar date={date} onChange={changeDate} />
        </div>
        {staff && students.isError && (
          <p className="text-sm text-destructive">Não foi possível carregar os alunos. <button className="underline" onClick={() => void students.refetch()}>Tentar novamente</button></p>
        )}
        {staff && students.data && studentList.length === 0 && <p className="text-sm text-muted-foreground">Nenhum aluno disponível para consulta.</p>}
      </header>

      {!staff && !roleLoading && (
        <section className="mb-6">
          {catalog.isLoading ? (
            <Skeleton className="h-52 w-full rounded-xl" />
          ) : catalog.isError ? (
            <ErrorBox message={errorMessage(catalog.error, "Não foi possível carregar o catálogo de eventos.")} onRetry={() => void catalog.refetch()} />
          ) : catalog.data && catalog.data.events.filter((e) => e.active && e.categoryActive).length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-card/60 p-6 text-center text-sm text-muted-foreground">
              O tutor ainda não cadastrou eventos para registro. Assim que houver, eles aparecem aqui.
            </div>
          ) : catalog.data ? (
            <EntryComposer key={date} date={date} catalog={catalog.data} onDirtyChange={setComposerDirty} />
          ) : null}
        </section>
      )}

      <section aria-label="Registros do dia">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            {staff ? <Eye className="h-4 w-4 text-muted-foreground" /> : <NotebookPen className="h-4 w-4 text-muted-foreground" />}
            {staff ? (selectedStudent ? `Registros de ${selectedStudent.name}` : "Registros") : "Registros do dia"}
            {entries.data && entries.data.length > 0 && <span className="rounded-full bg-secondary px-2 py-0.5 font-mono text-xs">{entries.data.length}</span>}
          </h2>
          {entriesEnabled && (
            <Button variant="ghost" size="sm" onClick={() => void entries.refetch()} disabled={entries.isFetching} data-testid="button-rt-refresh" aria-label="Atualizar registros">
              <RefreshCw className={`h-4 w-4 ${entries.isFetching ? "animate-spin" : ""}`} />
            </Button>
          )}
        </div>
        {staff && !studentId ? (
          <EmptyBox title="Escolha um aluno" text="Selecione o aluno e a data para ver os registros do pregão. A lista atualiza sozinha a cada 30 segundos." />
        ) : entries.isLoading || roleLoading ? (
          <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
        ) : entries.isError ? (
          <ErrorBox message={errorMessage(entries.error, "Não foi possível carregar os registros.")} onRetry={() => void entries.refetch()} />
        ) : entries.data && entries.data.length > 0 ? (
          <EntriesList entries={entries.data} readOnly={staff} />
        ) : (
          <EmptyBox title="Nada registrado neste pregão" text={staff ? "Este aluno não fez registros nesta data." : "Use o formulário acima para anotar o primeiro evento do dia."} />
        )}
      </section>
    </div>
  );
}

function EmptyBox({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-xl border border-dashed border-border bg-card/60 px-6 py-10 text-center" data-testid="status-rt-empty">
      <p className="font-serif text-lg font-semibold">{title}</p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{text}</p>
    </div>
  );
}

function ErrorBox({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
      <AlertCircle className="h-4 w-4 text-destructive" />
      <span className="flex-1">{message}</span>
      <Button size="sm" variant="outline" onClick={onRetry} data-testid="button-rt-retry">Tentar novamente</Button>
    </div>
  );
}
