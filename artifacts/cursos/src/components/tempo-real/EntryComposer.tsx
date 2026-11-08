import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useCreateRtEntry, getListRtEntriesQueryKey, getGetRtCatalogQueryKey } from "@workspace/api-client-react";
import type { RtCatalog, RtEvent } from "@workspace/api-client-react";
import { AlertTriangle, Loader2, Plus, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { EventPicker } from "./EventPicker";
import { ValueField } from "./ValueField";
import { ReminderNote } from "./ReminderNote";
import { errorMessage, isConflict, KIND_LABEL, newUuid, validateValue } from "@/lib/tempo-real";

interface Props {
  date: string;
  catalog: RtCatalog;
  onDirtyChange: (dirty: boolean) => void;
}

export function EntryComposer({ date, catalog, onDirtyChange }: Props) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const create = useCreateRtEntry();
  const [event, setEvent] = useState<RtEvent | null>(null);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const draftId = useRef(newUuid());

  const dirtyCb = useRef(onDirtyChange);
  dirtyCb.current = onDirtyChange;
  const dirty = event !== null || value !== "";
  useEffect(() => { dirtyCb.current(dirty); }, [dirty]);

  const current = useMemo(() => (event ? catalog.events.find((e) => e.id === event.id) ?? null : null), [catalog.events, event]);
  const stale = !!event && (!current || current.version !== event.version || !current.active || !current.categoryActive);
  const blocked = stale || conflict;

  const changeForm = () => { draftId.current = newUuid(); setError(""); };

  const pick = (ev: RtEvent) => {
    if (ev.id !== event?.id || ev.version !== event?.version) setValue("");
    setEvent(ev);
    setConflict(false);
    changeForm();
  };
  const reset = () => { setEvent(null); setValue(""); setConflict(false); changeForm(); };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!event || create.isPending || blocked) return;
    const v = validateValue(event, value);
    if (!v.ok) { setError(v.error); return; }
    setError("");
    create.mutate(
      { data: { id: draftId.current, date, eventId: event.id, eventVersion: event.version, value: v.value } },
      {
        onSuccess: () => {
          void qc.invalidateQueries({ queryKey: getListRtEntriesQueryKey({ date }) });
          toast({ title: "Registro salvo", description: event.name });
          draftId.current = newUuid();
          setValue("");
          setEvent(null);
        },
        onError: (err) => {
          if (isConflict(err)) {
            setConflict(true);
            void qc.invalidateQueries({ queryKey: getGetRtCatalogQueryKey() });
          }
          setError(errorMessage(err, "Não foi possível salvar o registro."));
        },
      },
    );
  };

  return (
    <form onSubmit={submit} className="rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5" aria-label="Novo registro" data-testid="form-rt-new-entry">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-base font-semibold">Novo registro</h2>
        {dirty && (
          <button type="button" onClick={reset} className="text-xs text-muted-foreground underline-offset-2 hover:underline" data-testid="button-rt-clear">Limpar</button>
        )}
      </div>
      <div className="grid gap-4 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Evento ou característica</label>
            <EventPicker events={catalog.events} categories={catalog.categories} selected={event} onSelect={pick} disabled={create.isPending} />
          </div>
          <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground self-center">Relativo a</span>
            <span data-testid="text-rt-category" className="font-medium">{event ? event.categoryName : <span className="text-muted-foreground">—</span>}</span>
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground self-center">Tipo</span>
            <span className="text-muted-foreground">{event ? KIND_LABEL[event.kind] : "—"}</span>
          </div>
          <div>
            <label htmlFor="rt-value" className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Resposta</label>
            {event ? (
              <ValueField id="rt-value" event={event} value={value} onChange={(v) => { setValue(v); changeForm(); }} disabled={create.isPending || blocked} invalid={!!error} />
            ) : (
              <p className="h-9 text-sm leading-9 text-muted-foreground">Escolha um evento para responder.</p>
            )}
          </div>
        </div>
        <div className="space-y-1">
          <span className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Lembrete</span>
          {event ? <ReminderNote text={event.reminder} /> : <p className="text-sm text-muted-foreground">O lembrete do tutor aparece aqui.</p>}
        </div>
      </div>

      {blocked && event && (
        <div role="alert" className="mt-4 flex flex-wrap items-center gap-3 rounded-md border border-amber-600/30 bg-amber-500/10 px-3 py-2 text-sm">
          <AlertTriangle className="h-4 w-4 text-amber-700" />
          <span className="flex-1">
            {current && current.active && current.categoryActive
              ? "Este evento foi alterado pelo tutor enquanto você preenchia. Selecione-o novamente para usar a versão atual."
              : "Este evento foi desativado ou removido do catálogo. Escolha outro evento."}
          </span>
          {current && current.active && current.categoryActive && (
            <Button type="button" size="sm" variant="outline" onClick={() => pick(current)} data-testid="button-rt-reselect">
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Reselecionar
            </Button>
          )}
        </div>
      )}
      {error && !blocked && <p role="alert" className="mt-3 text-sm text-destructive" data-testid="text-rt-error">{error}</p>}
      {error && blocked && <p className="mt-2 text-xs text-muted-foreground">{error}</p>}

      <div className="mt-4 flex justify-end">
        <Button type="submit" disabled={!event || create.isPending || blocked} data-testid="button-rt-save-entry">
          {create.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
          {create.isPending ? "Salvando..." : error ? "Tentar novamente" : "Adicionar ao pregão"}
        </Button>
      </div>
    </form>
  );
}
