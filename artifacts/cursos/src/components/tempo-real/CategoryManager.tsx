import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useCreateRtCategory, useUpdateRtCategory, useDeleteRtCategory, getGetRtCatalogQueryKey,
} from "@workspace/api-client-react";
import type { RtCategory } from "@workspace/api-client-react";
import { ArrowDown, ArrowUp, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { errorMessage } from "@/lib/tempo-real";

interface Props {
  categories: RtCategory[];
  onDirtyChange: (dirty: boolean) => void;
}

export function CategoryManager({ categories, onDirtyChange }: Props) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const create = useCreateRtCategory();
  const update = useUpdateRtCategory();
  const remove = useDeleteRtCategory();
  const [names, setNames] = useState<Record<number, string>>({});
  const [newName, setNewName] = useState("");
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState<RtCategory | null>(null);
  const busy = create.isPending || update.isPending || remove.isPending;

  const sorted = useMemo(() => [...categories].sort((a, b) => a.position - b.position || a.name.localeCompare(b.name)), [categories]);
  const dirtyIds = sorted.filter((c) => names[c.id] !== undefined && names[c.id] !== c.name).map((c) => c.id);
  const dirty = dirtyIds.length > 0 || newName.trim() !== "";
  useEffect(() => { onDirtyChange(dirty); }, [dirty, onDirtyChange]);

  const refresh = () => qc.invalidateQueries({ queryKey: getGetRtCatalogQueryKey() });
  const fail = (err: unknown) => setError(errorMessage(err));

  const save = (c: RtCategory, patch: Partial<RtCategory>) => {
    if (busy) return;
    setError("");
    const name = (patch.name ?? names[c.id] ?? c.name).trim();
    if (!name) { setError("O nome não pode ficar vazio."); return; }
    update.mutate(
      { id: c.id, data: { name, active: patch.active ?? c.active, position: patch.position ?? c.position } },
      {
        onSuccess: () => {
          setNames((n) => { const x = { ...n }; delete x[c.id]; return x; });
          void refresh();
        },
        onError: fail,
      },
    );
  };

  const move = async (index: number, dir: -1 | 1) => {
    const a = sorted[index];
    const b = sorted[index + dir];
    if (!a || !b || busy) return;
    setError("");
    const pa = a.position === b.position ? index * 10 : a.position;
    const pb = a.position === b.position ? (index + dir) * 10 : b.position;
    try {
      await update.mutateAsync({ id: a.id, data: { name: a.name, active: a.active, position: pb } });
      await update.mutateAsync({ id: b.id, data: { name: b.name, active: b.active, position: pa } });
    } catch (err) { fail(err); }
    void refresh();
  };

  const add = () => {
    const name = newName.trim();
    if (!name || busy) return;
    setError("");
    const position = sorted.length ? Math.min(10000, Math.max(...sorted.map((c) => c.position)) + 10) : 0;
    create.mutate(
      { data: { name, active: true, position } },
      { onSuccess: () => { setNewName(""); void refresh(); toast({ title: "Classificação criada" }); }, onError: fail },
    );
  };

  const confirmDelete = () => {
    if (!deleting || busy) return;
    remove.mutate(
      { id: deleting.id },
      {
        onSuccess: () => { setDeleting(null); void refresh(); toast({ title: "Classificação removida", description: "Se estava em uso, foi desativada e o histórico foi mantido." }); },
        onError: (err) => { setDeleting(null); fail(err); },
      },
    );
  };

  return (
    <section className="rounded-xl border border-border bg-card p-4 sm:p-5" aria-label="Classificações">
      <h2 className="text-base font-semibold">Classificações</h2>
      <p className="mb-3 text-xs text-muted-foreground">Aparecem como “Relativo a”. Inativas somem da seleção do aluno.</p>
      {sorted.length === 0 && <p className="mb-3 text-sm text-muted-foreground">Nenhuma classificação. Sugestão: Contexto e Barra.</p>}
      <ul className="space-y-1.5">
        {sorted.map((c, i) => {
          const value = names[c.id] ?? c.name;
          const changed = value !== c.name;
          return (
            <li key={c.id} className="flex items-center gap-1.5" data-testid={`row-rt-category-${c.id}`}>
              <div className="flex flex-col">
                <button type="button" aria-label="Subir" disabled={i === 0 || busy} onClick={() => void move(i, -1)} className="rounded p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30"><ArrowUp className="h-3 w-3" /></button>
                <button type="button" aria-label="Descer" disabled={i === sorted.length - 1 || busy} onClick={() => void move(i, 1)} className="rounded p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30"><ArrowDown className="h-3 w-3" /></button>
              </div>
              <Input
                value={value}
                maxLength={100}
                onChange={(e) => setNames((n) => ({ ...n, [c.id]: e.target.value }))}
                onKeyDown={(e) => { if (e.key === "Enter" && changed) save(c, {}); }}
                className={`h-8 flex-1 ${c.active ? "" : "text-muted-foreground line-through"}`}
                aria-label={`Nome de ${c.name}`}
                data-testid={`input-rt-category-${c.id}`}
              />
              {changed && (
                <Button size="icon" className="h-8 w-8" aria-label="Salvar nome" onClick={() => save(c, {})} disabled={busy} data-testid={`button-rt-category-save-${c.id}`}>
                  <Save className="h-3.5 w-3.5" />
                </Button>
              )}
              <Switch checked={c.active} onCheckedChange={(v) => save(c, { active: v, name: c.name })} disabled={busy || changed} aria-label={c.active ? "Desativar" : "Ativar"} data-testid={`switch-rt-category-${c.id}`} />
              <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" aria-label="Excluir" disabled={busy} onClick={() => setDeleting(c)} data-testid={`button-rt-category-delete-${c.id}`}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </li>
          );
        })}
      </ul>
      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <Input value={newName} maxLength={100} onChange={(e) => setNewName(e.target.value)} placeholder="Nova classificação" className="h-9" data-testid="input-rt-new-category" />
        <Button type="submit" size="sm" className="h-9" disabled={!newName.trim() || busy} data-testid="button-rt-add-category">
          {create.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          <span className="ml-1">Adicionar</span>
        </Button>
      </form>
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}

      <AlertDialog open={!!deleting} onOpenChange={(o) => { if (!o && !remove.isPending) setDeleting(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir “{deleting?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              Se a classificação nunca foi usada, ela será apagada. Se já existe evento ou registro ligado a ela, será apenas desativada, preservando o histórico dos alunos.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); confirmDelete(); }} disabled={remove.isPending} className="bg-destructive text-destructive-foreground hover:bg-destructive/90" data-testid="button-rt-category-delete-confirm">
              {remove.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
