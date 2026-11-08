import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useCreateRtEvent, useUpdateRtEvent, getGetRtCatalogQueryKey } from "@workspace/api-client-react";
import type { RtCategory, RtEvent, RtEventInput, RtKind } from "@workspace/api-client-react";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { errorMessage, isConflict, KIND_LABEL, parseBrNumber, useUnsavedGuard } from "@/lib/tempo-real";

interface Form {
  name: string; categoryId: string; kind: RtKind; reminder: string; unit: string;
  minimum: string; maximum: string; options: string; active: boolean; position: string;
}

function toForm(ev: RtEvent | null, nextPosition: number, defaultCat: number | undefined): Form {
  return ev
    ? {
        name: ev.name, categoryId: String(ev.categoryId), kind: ev.kind, reminder: ev.reminder, unit: ev.unit,
        minimum: ev.minimum === null ? "" : String(ev.minimum).replace(".", ","),
        maximum: ev.maximum === null ? "" : String(ev.maximum).replace(".", ","),
        options: ev.options.join("\n"), active: ev.active, position: String(ev.position),
      }
    : { name: "", categoryId: defaultCat ? String(defaultCat) : "", kind: "boolean", reminder: "", unit: "", minimum: "", maximum: "", options: "", active: true, position: String(nextPosition) };
}

interface Props {
  open: boolean;
  event: RtEvent | null;
  categories: RtCategory[];
  nextPosition: number;
  onClose: () => void;
  onDirtyChange: (dirty: boolean) => void;
}

export function EventFormDialog({ open, event, categories, nextPosition, onClose, onDirtyChange }: Props) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const create = useCreateRtEvent();
  const update = useUpdateRtEvent();
  const busy = create.isPending || update.isPending;
  const activeCats = categories.filter((c) => c.active || c.id === event?.categoryId);
  const [form, setForm] = useState<Form>(() => toForm(event, nextPosition, activeCats[0]?.id));
  const initial = useRef(JSON.stringify(form));
  const [error, setError] = useState("");
  const initKey = useRef<string | null>(null);

  useEffect(() => {
    const key = open ? `${event?.id ?? "new"}` : null;
    if (key && initKey.current !== key) {
      const f = toForm(event, nextPosition, activeCats[0]?.id);
      setForm(f);
      initial.current = JSON.stringify(f);
      setError("");
    }
    initKey.current = key;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, event?.id]);

  const dirty = open && JSON.stringify(form) !== initial.current;
  const dirtyCb = useRef(onDirtyChange);
  dirtyCb.current = onDirtyChange;
  useEffect(() => { dirtyCb.current(dirty); }, [dirty]);

  useUnsavedGuard(dirty, "O evento em edição não foi salvo. Sair mesmo assim?", busy);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const numeric = form.kind === "integer" || form.kind === "decimal";

  const close = () => {
    if (busy) return;
    if (dirty && !window.confirm("Descartar as alterações deste evento?")) return;
    onClose();
  };

  const parseNum = (s: string): number | null | "bad" => {
    const t = s.trim();
    if (!t) return null;
    return parseBrNumber(t) ?? "bad";
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const name = form.name.trim();
    if (!name) return setError("Informe o nome do evento.");
    if (!form.categoryId) return setError("Escolha a classificação.");
    const min = numeric ? parseNum(form.minimum) : null;
    const max = numeric ? parseNum(form.maximum) : null;
    if (min === "bad" || max === "bad") return setError("Limites devem ser números de até 1 trilhão em módulo (aceita vírgula, milhar e negativos).");
    if (form.kind === "integer" && ((min !== null && !Number.isInteger(min)) || (max !== null && !Number.isInteger(max)))) return setError("Para número inteiro, os limites devem ser inteiros.");
    if (min !== null && max !== null && min > max) return setError("O mínimo não pode ser maior que o máximo.");
    const options = form.kind === "choice" ? [...new Set(form.options.split("\n").map((o) => o.trim()).filter(Boolean))] : [];
    if (form.kind === "choice" && options.length < 2) return setError("Informe pelo menos duas opções, uma por linha.");
    if (options.length > 50) return setError("Máximo de 50 opções.");
    if (options.some((o) => o.length > 150)) return setError("Cada opção pode ter até 150 caracteres.");
    const position = Number(form.position);
    if (!Number.isInteger(position) || position < 0 || position > 10000) return setError("Posição deve ser um inteiro entre 0 e 10000.");
    setError("");
    const data: RtEventInput = {
      name, categoryId: Number(form.categoryId), kind: form.kind, reminder: form.reminder.trim(),
      unit: numeric ? form.unit.trim() : "", minimum: min, maximum: max, options, active: form.active, position,
    };
    const done = () => {
      void qc.invalidateQueries({ queryKey: getGetRtCatalogQueryKey() });
      toast({ title: event ? "Evento atualizado" : "Evento criado", description: name });
      initial.current = JSON.stringify(form);
      onClose();
    };
    const onError = (err: unknown) => {
      if (isConflict(err)) void qc.invalidateQueries({ queryKey: getGetRtCatalogQueryKey() });
      setError(isConflict(err) ? "Outra pessoa alterou este evento. Feche, reabra e refaça a alteração." : errorMessage(err));
    };
    if (event) update.mutate({ id: event.id, data: { ...data, version: event.version } }, { onSuccess: done, onError });
    else create.mutate({ data }, { onSuccess: done, onError });
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent className="w-[calc(100vw-2rem)] min-w-0 max-w-[calc(100vw-2rem)] max-h-[92dvh] overflow-x-hidden overflow-y-auto sm:max-w-xl">
        <form onSubmit={submit} className="min-w-0 space-y-4 [&_*]:min-w-0 [&_button>span]:truncate">
          <DialogHeader>
            <DialogTitle>{event ? "Editar evento" : "Novo evento"}</DialogTitle>
            <DialogDescription>
              {event ? "Registros já feitos mantêm a definição anterior. As mudanças valem para novos registros." : "Defina o que o aluno vai observar e como responde."}
            </DialogDescription>
          </DialogHeader>
          <Field label="Nome" htmlFor="ev-name">
            <Input id="ev-name" value={form.name} maxLength={200} onChange={(e) => set("name", e.target.value)} placeholder="Ex.: Tamanho do gap" data-testid="input-rt-event-name" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Relativo a">
              <Select value={form.categoryId || undefined} onValueChange={(v) => set("categoryId", v)}>
                <SelectTrigger data-testid="select-rt-event-category"><SelectValue placeholder="Classificação" /></SelectTrigger>
                <SelectContent>{activeCats.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}{!c.active ? " (inativa)" : ""}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
            <Field label="Tipo de resposta">
              <Select value={form.kind} onValueChange={(v) => set("kind", v as RtKind)}>
                <SelectTrigger data-testid="select-rt-event-kind"><SelectValue /></SelectTrigger>
                <SelectContent>{Object.entries(KIND_LABEL).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
          </div>
          {numeric && (
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Unidade" htmlFor="ev-unit"><Input id="ev-unit" value={form.unit} maxLength={40} onChange={(e) => set("unit", e.target.value)} placeholder="pontos" data-testid="input-rt-event-unit" /></Field>
              <Field label="Mínimo" htmlFor="ev-min"><Input id="ev-min" inputMode="decimal" value={form.minimum} onChange={(e) => set("minimum", e.target.value)} placeholder="sem limite" className="font-mono" data-testid="input-rt-event-min" /></Field>
              <Field label="Máximo" htmlFor="ev-max"><Input id="ev-max" inputMode="decimal" value={form.maximum} onChange={(e) => set("maximum", e.target.value)} placeholder="sem limite" className="font-mono" data-testid="input-rt-event-max" /></Field>
            </div>
          )}
          {form.kind === "choice" && (
            <Field label="Opções (uma por linha)" htmlFor="ev-opts">
              <Textarea id="ev-opts" rows={4} value={form.options} onChange={(e) => set("options", e.target.value)} placeholder={"Alta\nBaixa\nLateral"} data-testid="input-rt-event-options" />
            </Field>
          )}
          <Field label="Lembrete (opcional)" htmlFor="ev-rem">
            <Textarea id="ev-rem" rows={3} maxLength={2000} value={form.reminder} onChange={(e) => set("reminder", e.target.value)} placeholder="Ex.: Possível trade de ORB" data-testid="input-rt-event-reminder" />
          </Field>
          <div className="flex flex-wrap items-end gap-6">
            <Field label="Posição" htmlFor="ev-pos"><Input id="ev-pos" type="number" min={0} max={10000} value={form.position} onChange={(e) => set("position", e.target.value)} className="w-28 font-mono" data-testid="input-rt-event-position" /></Field>
            <label className="flex items-center gap-2 pb-2 text-sm">
              <Switch checked={form.active} onCheckedChange={(v) => set("active", v)} data-testid="switch-rt-event-active" /> Ativo para seleção
            </label>
          </div>
          {error && <p role="alert" className="text-sm text-destructive" data-testid="text-rt-event-error">{error}</p>}
          <DialogFooter className="gap-2">
            <Button type="button" variant="ghost" onClick={close} disabled={busy}>Cancelar</Button>
            <Button type="submit" disabled={busy || (!!event && !dirty)} data-testid="button-rt-event-save">
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{busy ? "Salvando..." : "Salvar evento"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, htmlFor, children }: { label: string; htmlFor?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <label htmlFor={htmlFor} className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{label}</label>
      {children}
    </div>
  );
}
