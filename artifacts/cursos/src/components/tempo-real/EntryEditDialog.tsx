import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useUpdateRtEntry, getListRtEntriesQueryKey } from "@workspace/api-client-react";
import type { RtEntry } from "@workspace/api-client-react";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { ValueField } from "./ValueField";
import { ReminderNote } from "./ReminderNote";
import { editableValue, errorMessage, formatTime, KIND_LABEL, useUnsavedGuard, validateValue } from "@/lib/tempo-real";

interface Props {
  entry: RtEntry | null;
  latest: RtEntry | null;
  onClose: () => void;
}

export function EntryEditDialog({ entry, latest, onClose }: Props) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const update = useUpdateRtEntry();
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const initFor = useRef<string | null>(null);
  const original = useRef("");

  useEffect(() => {
    if (entry && initFor.current !== entry.id) {
      initFor.current = entry.id;
      const v = editableValue(entry.snapshot, entry.value);
      setValue(v);
      original.current = v;
      setError("");
    }
    if (!entry) initFor.current = null;
  }, [entry]);

  const dirty = !!entry && value !== original.current;
  useUnsavedGuard(dirty, "A edição deste registro não foi salva. Sair mesmo assim?", update.isPending);
  const changedElsewhere = !!entry && !!latest && latest.revision !== entry.revision;

  const close = () => {
    if (update.isPending) return;
    if (dirty && !window.confirm("Descartar a alteração deste registro?")) return;
    onClose();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!entry || update.isPending) return;
    const v = validateValue(entry.snapshot, value);
    if (!v.ok) { setError(v.error); return; }
    update.mutate(
      { id: entry.id, data: { value: v.value, revision: entry.revision } },
      {
        onSuccess: () => {
          void qc.invalidateQueries({ queryKey: getListRtEntriesQueryKey() });
          toast({ title: "Registro atualizado" });
          original.current = value;
          onClose();
        },
        onError: (err) => setError(errorMessage(err, "Não foi possível salvar a alteração.")),
      },
    );
  };

  return (
    <Dialog open={!!entry} onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent className="sm:max-w-lg">
        {entry && (
          <form onSubmit={submit} className="space-y-4">
            <DialogHeader>
              <DialogTitle className="text-lg">{entry.snapshot.name}</DialogTitle>
              <DialogDescription>
                {entry.snapshot.categoryName} · {KIND_LABEL[entry.snapshot.kind]} · registrado às {formatTime(entry.createdAt)}
              </DialogDescription>
            </DialogHeader>
            <p className="text-xs text-muted-foreground">Somente a resposta pode ser alterada. O evento mantém a definição vigente quando foi registrado.</p>
            <div>
              <label htmlFor="rt-edit-value" className="mb-1 block text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Resposta</label>
              <ValueField id="rt-edit-value" testId="input-rt-edit-value" event={entry.snapshot} value={value} onChange={(v) => { setValue(v); setError(""); }} disabled={update.isPending} invalid={!!error} />
            </div>
            <ReminderNote text={entry.snapshot.reminder} />
            {changedElsewhere && <p role="alert" className="text-sm text-amber-700">Este registro foi alterado em outra janela. Salvar pode gerar conflito; feche e reabra para ver a versão atual.</p>}
            {error && <p role="alert" className="text-sm text-destructive" data-testid="text-rt-edit-error">{error}</p>}
            <DialogFooter className="gap-2">
              <Button type="button" variant="ghost" onClick={close} disabled={update.isPending} data-testid="button-rt-edit-cancel">Cancelar</Button>
              <Button type="submit" disabled={!dirty || update.isPending} data-testid="button-rt-edit-save">
                {update.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {update.isPending ? "Salvando..." : "Salvar alteração"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
