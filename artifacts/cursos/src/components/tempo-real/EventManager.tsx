import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useDeleteRtEvent, useUpdateRtEvent, getGetRtCatalogQueryKey } from "@workspace/api-client-react";
import type { RtCategory, RtEvent, RtEventInput } from "@workspace/api-client-react";
import { ArrowDown, ArrowUp, Loader2, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { errorMessage, formatNumber, KIND_LABEL } from "@/lib/tempo-real";
import { EventFormDialog } from "./EventFormDialog";

interface Props {
  events: RtEvent[];
  categories: RtCategory[];
  onDirtyChange: (dirty: boolean) => void;
}

function toInput(ev: RtEvent, patch: Partial<RtEventInput>): RtEventInput {
  return {
    name: ev.name, categoryId: ev.categoryId, kind: ev.kind, reminder: ev.reminder, unit: ev.unit,
    minimum: ev.minimum, maximum: ev.maximum, options: ev.options, active: ev.active, position: ev.position,
    version: ev.version, ...patch,
  };
}

export function EventManager({ events, categories, onDirtyChange }: Props) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const update = useUpdateRtEvent();
  const remove = useDeleteRtEvent();
  const [search, setSearch] = useState("");
  const [cat, setCat] = useState("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<RtEvent | null>(null);
  const [deleting, setDeleting] = useState<RtEvent | null>(null);
  const [error, setError] = useState("");
  const busy = update.isPending || remove.isPending;

  const catPos = useMemo(() => new Map(categories.map((c) => [c.id, c.position])), [categories]);
  const sorted = useMemo(
    () => [...events].sort((a, b) => (catPos.get(a.categoryId) ?? 0) - (catPos.get(b.categoryId) ?? 0) || a.categoryId - b.categoryId || a.position - b.position || a.name.localeCompare(b.name)),
    [events, catPos],
  );
  const q = search.trim().toLowerCase();
  const filtered = sorted.filter((e) => (cat === "all" || String(e.categoryId) === cat) && (!q || e.name.toLowerCase().includes(q) || e.reminder.toLowerCase().includes(q)));
  const nextPosition = events.length ? Math.min(10000, Math.max(...events.map((e) => e.position)) + 10) : 0;
  const canReorder = !q;
  const refresh = () => qc.invalidateQueries({ queryKey: getGetRtCatalogQueryKey() });

  const toggle = (ev: RtEvent, active: boolean) => {
    if (busy) return;
    setError("");
    update.mutate({ id: ev.id, data: toInput(ev, { active }) }, { onSuccess: () => void refresh(), onError: (e) => { setError(errorMessage(e)); void refresh(); } });
  };

  const move = async (ev: RtEvent, dir: -1 | 1) => {
    const group = sorted.filter((e) => e.categoryId === ev.categoryId);
    const i = group.findIndex((e) => e.id === ev.id);
    const other = group[i + dir];
    if (!other || busy) return;
    setError("");
    const same = ev.position === other.position;
    const pa = same ? i * 10 : ev.position;
    const pb = same ? (i + dir) * 10 : other.position;
    try {
      await update.mutateAsync({ id: ev.id, data: toInput(ev, { position: pb }) });
      await update.mutateAsync({ id: other.id, data: toInput(other, { position: pa }) });
    } catch (e) { setError(errorMessage(e)); }
    void refresh();
  };

  const confirmDelete = () => {
    if (!deleting || busy) return;
    remove.mutate({ id: deleting.id }, {
      onSuccess: () => { setDeleting(null); void refresh(); toast({ title: "Evento removido", description: "Se já tinha registros, foi desativado e o histórico foi mantido." }); },
      onError: (e) => { setDeleting(null); setError(errorMessage(e)); },
    });
  };

  const openNew = () => { setEditing(null); setFormOpen(true); };

  return (
    <section className="rounded-xl border border-border bg-card p-4 sm:p-5" aria-label="Eventos">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">Eventos e características</h2>
          <p className="text-xs text-muted-foreground">{events.length} no catálogo · {events.filter((e) => e.active).length} ativos</p>
        </div>
        <Button size="sm" onClick={openNew} disabled={categories.filter((c) => c.active).length === 0} data-testid="button-rt-new-event">
          <Plus className="mr-1.5 h-4 w-4" /> Novo evento
        </Button>
      </div>
      <div className="mb-3 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Pesquisar por nome ou lembrete" className="h-9 pl-8" data-testid="input-rt-event-search" />
        </div>
        <Select value={cat} onValueChange={setCat}>
          <SelectTrigger className="h-9 sm:w-48" data-testid="select-rt-event-filter"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas as classificações</SelectItem>
            {categories.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      {error && <p role="alert" className="mb-2 text-sm text-destructive">{error}</p>}
      {categories.filter((c) => c.active).length === 0 && <p className="mb-2 text-sm text-muted-foreground">Crie ou ative uma classificação para cadastrar eventos.</p>}

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground" data-testid="status-rt-events-empty">
          {events.length === 0 ? "Nenhum evento cadastrado. Comece por algo como “Tamanho do gap” ou “B1 deu sinais de lateralidade?”." : "Nenhum evento corresponde à pesquisa."}
        </div>
      ) : (
        <ul className="divide-y divide-border/70 rounded-lg border border-border">
          {filtered.map((ev) => {
            const group = sorted.filter((e) => e.categoryId === ev.categoryId);
            const gi = group.findIndex((e) => e.id === ev.id);
            const limits = [ev.minimum !== null ? `mín ${formatNumber(ev.minimum)}` : "", ev.maximum !== null ? `máx ${formatNumber(ev.maximum)}` : ""].filter(Boolean).join(" · ");
            return (
              <li key={ev.id} className={cn("flex items-start gap-2 px-2.5 py-2.5", !ev.active && "bg-muted/40")} data-testid={`row-rt-event-${ev.id}`}>
                {canReorder && (
                  <div className="flex flex-col pt-0.5">
                    <button type="button" aria-label={`Subir ${ev.name}`} disabled={gi === 0 || busy} onClick={() => void move(ev, -1)} className="rounded p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30"><ArrowUp className="h-3 w-3" /></button>
                    <button type="button" aria-label={`Descer ${ev.name}`} disabled={gi === group.length - 1 || busy} onClick={() => void move(ev, 1)} className="rounded p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30"><ArrowDown className="h-3 w-3" /></button>
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className={cn("font-medium", !ev.active && "text-muted-foreground")}>{ev.name}</span>
                    {!ev.active && <span className="rounded bg-foreground/10 px-1.5 text-[10px] font-semibold uppercase">inativo</span>}
                    {!ev.categoryActive && <span className="rounded bg-amber-500/15 px-1.5 text-[10px] font-semibold uppercase text-amber-800">classificação inativa</span>}
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {ev.categoryName} · {KIND_LABEL[ev.kind]}{ev.unit ? ` (${ev.unit})` : ""}{limits ? ` · ${limits}` : ""}{ev.kind === "choice" ? ` · ${ev.options.length} opções` : ""} · v{ev.version}
                  </p>
                  {ev.reminder && <p className="mt-1 line-clamp-2 text-xs italic text-foreground/80">{ev.reminder}</p>}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Switch checked={ev.active} onCheckedChange={(v) => toggle(ev, v)} disabled={busy} aria-label={ev.active ? "Desativar evento" : "Ativar evento"} data-testid={`switch-rt-event-${ev.id}`} />
                  <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Editar evento" onClick={() => { setEditing(ev); setFormOpen(true); }} data-testid={`button-rt-event-edit-${ev.id}`}><Pencil className="h-3.5 w-3.5" /></Button>
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" aria-label="Excluir evento" disabled={busy} onClick={() => setDeleting(ev)} data-testid={`button-rt-event-delete-${ev.id}`}><Trash2 className="h-3.5 w-3.5" /></Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {!canReorder && filtered.length > 0 && <p className="mt-2 text-xs text-muted-foreground">Limpe a pesquisa para reordenar.</p>}

      <EventFormDialog
        open={formOpen}
        event={editing}
        categories={categories}
        nextPosition={nextPosition}
        onClose={() => { setFormOpen(false); setEditing(null); onDirtyChange(false); }}
        onDirtyChange={onDirtyChange}
      />

      <AlertDialog open={!!deleting} onOpenChange={(o) => { if (!o && !remove.isPending) setDeleting(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir “{deleting?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              Se nenhum aluno usou este evento, ele será apagado. Se já existem registros, ele será apenas desativado: some da seleção, mas os registros antigos continuam com nome, tipo e lembrete originais.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); confirmDelete(); }} disabled={remove.isPending} className="bg-destructive text-destructive-foreground hover:bg-destructive/90" data-testid="button-rt-event-delete-confirm">
              {remove.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
