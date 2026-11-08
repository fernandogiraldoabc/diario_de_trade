import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useDeleteRtEntry, getListRtEntriesQueryKey } from "@workspace/api-client-react";
import type { RtEntry } from "@workspace/api-client-react";
import { Loader2, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { displayValue, errorMessage, formatStamp, formatTime } from "@/lib/tempo-real";
import { ReminderButton } from "./ReminderNote";
import { EntryEditDialog } from "./EntryEditDialog";

interface Props {
  entries: RtEntry[];
  readOnly: boolean;
}

export function EntriesList({ entries, readOnly }: Props) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const del = useDeleteRtEntry();
  const [editing, setEditing] = useState<RtEntry | null>(null);
  const [deleting, setDeleting] = useState<RtEntry | null>(null);
  const [delError, setDelError] = useState("");

  const sorted = useMemo(() => [...entries].sort((a, b) => a.createdAt.localeCompare(b.createdAt)), [entries]);
  const occurrence = useMemo(() => {
    const count = new Map<number, number>();
    const total = new Map<number, number>();
    for (const e of sorted) total.set(e.eventId, (total.get(e.eventId) ?? 0) + 1);
    const map = new Map<string, string>();
    for (const e of sorted) {
      const n = (count.get(e.eventId) ?? 0) + 1;
      count.set(e.eventId, n);
      if ((total.get(e.eventId) ?? 0) > 1) map.set(e.id, `${n}a`);
    }
    return map;
  }, [sorted]);
  const latestEditing = editing ? entries.find((e) => e.id === editing.id) ?? null : null;

  const confirmDelete = () => {
    if (!deleting || del.isPending) return;
    del.mutate(
      { id: deleting.id, data: { revision: deleting.revision } },
      {
        onSuccess: () => {
          void qc.invalidateQueries({ queryKey: getListRtEntriesQueryKey() });
          toast({ title: "Registro excluído" });
          setDeleting(null);
        },
        onError: (err) => setDelError(errorMessage(err, "Não foi possível excluir.")),
      },
    );
  };

  const edited = (e: RtEntry) => e.updatedAt !== e.createdAt && e.revision > 1;

  return (
    <>
      {/* Desktop table */}
      <div className="hidden overflow-hidden rounded-xl border border-border bg-card md:block">
        <table className="w-full text-sm" data-testid="table-rt-entries">
          <thead>
            <tr className="border-b border-border bg-muted/50 text-left text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
              <th className="w-24 px-3 py-2 font-semibold">Horário</th>
              <th className="w-28 px-3 py-2 font-semibold">Relativo a</th>
              <th className="px-3 py-2 font-semibold">Evento ou característica</th>
              <th className="px-3 py-2 font-semibold">Resposta</th>
              <th className="w-28 px-3 py-2 font-semibold">Lembrete</th>
              {!readOnly && <th className="w-24 px-3 py-2"><span className="sr-only">Ações</span></th>}
            </tr>
          </thead>
          <tbody>
            {sorted.map((e) => (
              <tr key={e.id} className="border-b border-border/60 last:border-0 hover:bg-muted/30" data-testid={`row-rt-entry-${e.id}`}>
                <td className="px-3 py-2 align-top">
                  <div className="font-mono tabular-nums">{formatTime(e.createdAt)}</div>
                  {edited(e) && <div className="text-[11px] text-muted-foreground">edit. {formatStamp(e.updatedAt)}</div>}
                </td>
                <td className="px-3 py-2 align-top text-muted-foreground">{e.snapshot.categoryName}</td>
                <td className="px-3 py-2 align-top">
                  <span className="font-medium">{e.snapshot.name}</span>
                  {occurrence.get(e.id) && <span className="ml-2 rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px]">{occurrence.get(e.id)}</span>}
                </td>
                <td className="px-3 py-2 align-top" data-testid={`text-rt-value-${e.id}`}><ValueBadge entry={e} /></td>
                <td className="px-3 py-2 align-top"><ReminderButton text={e.snapshot.reminder} testId={`button-rt-reminder-${e.id}`} /></td>
                {!readOnly && (
                  <td className="px-2 py-1.5 text-right align-top">
                    <RowActions onEdit={() => setEditing(e)} onDelete={() => { setDelError(""); setDeleting(e); }} id={e.id} />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile cards */}
      <ol className="space-y-2 md:hidden" data-testid="list-rt-entries-mobile">
        {sorted.map((e) => (
          <li key={e.id} className="rounded-lg border border-border bg-card p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="font-mono tabular-nums text-foreground">{formatTime(e.createdAt)}</span>
                  <span>{e.snapshot.categoryName}</span>
                  {occurrence.get(e.id) && <span className="rounded bg-secondary px-1.5 font-mono text-[10px]">{occurrence.get(e.id)}</span>}
                </div>
                <p className="mt-1 font-medium leading-snug">{e.snapshot.name}</p>
              </div>
              {!readOnly && <RowActions onEdit={() => setEditing(e)} onDelete={() => { setDelError(""); setDeleting(e); }} id={`m-${e.id}`} />}
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <ValueBadge entry={e} />
              <ReminderButton text={e.snapshot.reminder} testId={`button-rt-reminder-m-${e.id}`} />
            </div>
            {edited(e) && <p className="mt-1 text-[11px] text-muted-foreground">Editado {formatStamp(e.updatedAt)}</p>}
          </li>
        ))}
      </ol>

      {!readOnly && <EntryEditDialog entry={editing} latest={latestEditing} onClose={() => setEditing(null)} />}

      <AlertDialog open={!!deleting} onOpenChange={(o) => { if (!o && !del.isPending) setDeleting(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir este registro?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting ? `${deleting.snapshot.name} — ${displayValue(deleting.snapshot, deleting.value)}, às ${formatTime(deleting.createdAt)}. ` : ""}
              Esta ação não pode ser desfeita. Outras ocorrências do mesmo evento continuam salvas.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {delError && <p role="alert" className="text-sm text-destructive">{delError}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={del.isPending} data-testid="button-rt-delete-cancel">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(ev) => { ev.preventDefault(); confirmDelete(); }}
              disabled={del.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              data-testid="button-rt-delete-confirm"
            >
              {del.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function ValueBadge({ entry }: { entry: RtEntry }) {
  const s = entry.snapshot;
  const text = displayValue(s, entry.value);
  if (s.kind === "boolean") {
    return (
      <span className={cn("inline-block rounded px-2 py-0.5 text-xs font-semibold", entry.value === "true" ? "bg-primary/12 text-primary" : "bg-foreground/10 text-foreground")}>{text}</span>
    );
  }
  if (s.kind === "integer" || s.kind === "decimal") return <span className="font-mono tabular-nums">{text}</span>;
  return <span className="break-words whitespace-pre-wrap">{text}</span>;
}

function RowActions({ onEdit, onDelete, id }: { onEdit: () => void; onDelete: () => void; id: string }) {
  return (
    <div className="flex shrink-0 justify-end gap-0.5">
      <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Editar registro" onClick={onEdit} data-testid={`button-rt-edit-${id}`}><Pencil className="h-3.5 w-3.5" /></Button>
      <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" aria-label="Excluir registro" onClick={onDelete} data-testid={`button-rt-delete-${id}`}><Trash2 className="h-3.5 w-3.5" /></Button>
    </div>
  );
}
