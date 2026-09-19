import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, Link } from "wouter";
import {
  useGetAnalystOperatorDay,
  useUpsertAnalystOperatorDay,
  useCreateAnalystOperatorTrade,
  useUpdateAnalystOperatorTrade,
  useDeleteAnalystOperatorTrade,
  useDeleteAnalystOperatorDay,
  AnalystOperatorTag,
  AnalystOperatorTrade
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { getListAnalystOperatorDaysQueryKey, getGetAnalystOperatorDayQueryKey } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ImageUpload } from "@/components/journal/ImageUpload";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ArrowLeft, ChevronDown, ChevronUp, Plus, Save, Trash2, Scale, BarChart2, Tag, BookOpen, Calculator } from "lucide-react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { Checkbox } from "@/components/ui/checkbox";

function TradeCard({
  trade,
  index,
  onUpdate,
  onDelete,
  onMove,
  canMoveUp,
  canMoveDown,
}: {
  trade: AnalystOperatorTrade;
  index: number;
  onUpdate: (id: number, data: { analystR?: number | null; operatorR?: number | null; tags?: AnalystOperatorTag[]; order?: number }) => void;
  onDelete: (id: number) => void;
  onMove: (direction: "up" | "down") => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
}) {
  const [analystR, setAnalystR] = useState(trade.analystR?.toString() ?? "");
  const [operatorR, setOperatorR] = useState(trade.operatorR?.toString() ?? "");
  const [selectedTags, setSelectedTags] = useState<AnalystOperatorTag[]>(trade.tags ?? []);
  const [notes, setNotes] = useState(trade.notes ?? "");
  const notesRef = useRef(notes);

  const analystRef = useRef(analystR);
  const operatorRef = useRef(operatorR);

  useEffect(() => { analystRef.current = analystR; }, [analystR]);
  useEffect(() => { operatorRef.current = operatorR; }, [operatorR]);
  useEffect(() => { notesRef.current = notes; }, [notes]);

  const seededId = useRef<number | null>(null);
  useEffect(() => {
    if (seededId.current !== trade.id) {
      seededId.current = trade.id;
      setAnalystR(trade.analystR?.toString() ?? "");
      setOperatorR(trade.operatorR?.toString() ?? "");
      setSelectedTags(trade.tags ?? []);
      setNotes(trade.notes ?? "");
    }
  }, [trade.id, trade.analystR, trade.operatorR, trade.tags, trade.notes]);

  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleSave = useCallback(() => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => {
      const aVal = analystRef.current ? parseFloat(analystRef.current) : null;
      const oVal = operatorRef.current ? parseFloat(operatorRef.current) : null;
      onUpdate(trade.id, { 
        analystR: isNaN(aVal as any) ? null : aVal, 
        operatorR: isNaN(oVal as any) ? null : oVal,
        notes: notesRef.current || null,
      });
    }, 1500);
  }, [trade.id, onUpdate]);

  useEffect(() => () => { if (debounceTimer.current) clearTimeout(debounceTimer.current); }, []);

  const handleChange = (type: 'analyst' | 'operator', val: string) => {
    // Allows only -99.9 through 99.9, keeping an in-progress "-" valid.
    if (val !== "" && val !== "-" && !/^-?\d{0,2}(?:\.\d{0,1})?$/.test(val)) return;
    const numericValue = val === "" || val === "-" ? null : Number(val);
    if (numericValue !== null && (Number.isNaN(numericValue) || Math.abs(numericValue) > 99.9)) return;
    
    if (type === 'analyst') {
      setAnalystR(val);
      analystRef.current = val;
    } else {
      setOperatorR(val);
      operatorRef.current = val;
    }
    scheduleSave();
  };

  const handleTagToggle = (tag: AnalystOperatorTag) => {
    const nextTags = selectedTags.includes(tag)
      ? selectedTags.filter((selectedTag) => selectedTag !== tag)
      : [...selectedTags, tag];
    setSelectedTags(nextTags);
    onUpdate(trade.id, { tags: nextTags });
  };

  const handleBlur = () => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    const aVal = analystRef.current ? parseFloat(analystRef.current) : null;
    const oVal = operatorRef.current ? parseFloat(operatorRef.current) : null;
    onUpdate(trade.id, { 
      analystR: isNaN(aVal as any) ? null : aVal, 
      operatorR: isNaN(oVal as any) ? null : oVal,
      notes: notesRef.current || null,
    });
  };

  return (
    <div className="bg-card border border-border/60 rounded-xl overflow-hidden shadow-sm flex flex-col md:flex-row">
      <div className="flex flex-row md:flex-col justify-center items-center gap-2 md:gap-0 px-4 py-3 border-b md:border-b-0 md:border-r border-border/40 bg-secondary/20 md:min-w-[104px]">
        <span className="text-xs uppercase font-bold text-muted-foreground tracking-wider md:mb-1">Trade</span>
        <span className="text-xl font-serif font-bold text-foreground">#{index + 1}</span>
      </div>
      <div className="flex-1 min-w-0 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[minmax(130px,0.8fr)_minmax(140px,0.9fr)_minmax(280px,1.7fr)] gap-4 items-center">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">R do Analista (Ideal)</label>
            <Input
              type="text"
              placeholder="Ex: 2.5"
              value={analystR}
              onChange={(e) => handleChange('analyst', e.target.value)}
              onBlur={handleBlur}
              className="h-9 w-full max-w-[110px] bg-background font-mono"
              data-testid={`input-analyst-r-${trade.id}`}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">R do Operador (Real)</label>
            <Input
              type="text"
              placeholder="Ex: 1.2"
              value={operatorR}
              onChange={(e) => handleChange('operator', e.target.value)}
              onBlur={handleBlur}
              className="h-9 w-full max-w-[110px] bg-background font-mono"
              data-testid={`input-operator-r-${trade.id}`}
            />
          </div>
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2">
              <Tag className="h-4 w-4 text-primary" />
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Erros deste trade</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {Object.values(AnalystOperatorTag).map((tag) => {
                const isSelected = selectedTags.includes(tag);
                const tagCode = tag.split(" - ")[0];
                return (
                  <label
                    key={`${trade.id}-${tag}`}
                    htmlFor={`trade-${trade.id}-tag-${tag}`}
                    title={tag}
                    className={cn(
                      "flex items-center gap-2 rounded-lg border px-2.5 py-1.5 cursor-pointer transition-colors",
                      isSelected
                        ? "border-primary/40 bg-primary/5 text-primary"
                        : "border-border/50 text-muted-foreground hover:border-primary/30",
                    )}
                  >
                    <Checkbox
                      id={`trade-${trade.id}-tag-${tag}`}
                      checked={isSelected}
                      onCheckedChange={() => handleTagToggle(tag)}
                      data-testid={`checkbox-${tagCode.toLowerCase()}-${trade.id}`}
                    />
                    <span className="text-xs font-medium">{tagCode}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
        <Textarea
          placeholder="Justifique suas ações neste trade"
          value={notes}
          onChange={(e) => { setNotes(e.target.value); notesRef.current = e.target.value; scheduleSave(); }}
          onBlur={handleBlur}
          rows={2}
          className="resize-none text-sm bg-background"
          data-testid={`textarea-notes-${trade.id}`}
        />
      </div>
      <div className="flex items-center justify-center p-3 border-t md:border-t-0 md:border-l border-border/40 bg-secondary/10 md:min-w-[122px]">
        <div className="flex flex-row md:flex-col items-center justify-center gap-2">
          <span className={cn(
            "text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-widest",
            trade.classification === 'above' ? "bg-emerald-100 text-emerald-700" :
            trade.classification === 'aligned' ? "bg-blue-100 text-blue-700" :
            trade.classification === 'below' ? "bg-rose-100 text-rose-700" :
            "bg-muted text-muted-foreground"
          )}>
            {trade.classification === 'above' ? 'Acima' : trade.classification === 'aligned' ? 'Alinhado' : trade.classification === 'below' ? 'Abaixo' : 'Pendente'}
          </span>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground"
              onClick={() => onMove("up")}
              disabled={!canMoveUp}
              aria-label="Mover trade para cima"
              title="Mover para cima"
              data-testid={`button-move-up-${trade.id}`}
            >
              <ChevronUp className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground"
              onClick={() => onMove("down")}
              disabled={!canMoveDown}
              aria-label="Mover trade para baixo"
              title="Mover para baixo"
              data-testid={`button-move-down-${trade.id}`}
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
              onClick={() => onDelete(trade.id)}
              aria-label="Remover trade"
              title="Remover trade"
              data-testid={`button-delete-trade-${trade.id}`}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

type DayDraft = {
  comparisonImageUrl: string | null;
  operatorText: string | null;
};

function sameDayDraft(a: DayDraft | null, b: DayDraft): boolean {
  return Boolean(
    a
    && a.comparisonImageUrl === b.comparisonImageUrl
    && a.operatorText === b.operatorText,
  );
}

function isTradeComplete(trade: AnalystOperatorTrade): boolean {
  return (
    trade.analystR != null
    && trade.operatorR != null
    && Boolean(trade.notes?.trim())
  );
}

export default function AnalystOperatorDay({ params }: { params: { date: string } }) {
  const { date } = params;
  const [, setLocation] = useLocation();
  const qc = useQueryClient();
  const { toast } = useToast();

  const { data: day, isLoading } = useGetAnalystOperatorDay(date);

  const [comparisonImage, setComparisonImage] = useState<string | null>(null);
  const [operatorText, setOperatorText] = useState("");
  const [dirty, setDirty] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [reflectionSaveState, setReflectionSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const reflectionTextRef = useRef("");
  const reflectionSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const desiredDraftRef = useRef<DayDraft>({ comparisonImageUrl: null, operatorText: null });
  const acknowledgedDraftRef = useRef<DayDraft | null>(null);
  const saveLoopRunningRef = useRef(false);
  const saveRequestedRef = useRef(false);
  const manualConfirmationRequestedRef = useRef(false);

  const seeded = useRef(false);
  useEffect(() => {
    if (day && !seeded.current) {
      seeded.current = true;
      const savedImage = day.comparisonImageUrl ?? null;
      const savedReflection = day.operatorText ?? "";
      const savedDraft = {
        comparisonImageUrl: savedImage,
        operatorText: savedReflection || null,
      };
      setComparisonImage(savedImage);
      setOperatorText(savedReflection);
      reflectionTextRef.current = savedReflection;
      desiredDraftRef.current = savedDraft;
      acknowledgedDraftRef.current = savedDraft;
      setReflectionSaveState("saved");
    }
  }, [day]);

  const upsert = useUpsertAnalystOperatorDay({
    mutation: {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListAnalystOperatorDaysQueryKey() });
        qc.invalidateQueries({ queryKey: getGetAnalystOperatorDayQueryKey(date) });
      },
    },
  });

  const createTrade = useCreateAnalystOperatorTrade({
    mutation: {
      onSuccess: () => qc.invalidateQueries({ queryKey: getGetAnalystOperatorDayQueryKey(date) }),
      onError: () => {
        toast({
          description: "Preencha o R do Analista, o R do Operador e a justificativa antes de adicionar um novo trade.",
          variant: "destructive",
        });
        qc.invalidateQueries({ queryKey: getGetAnalystOperatorDayQueryKey(date) });
      },
    },
  });

  const updateTrade = useUpdateAnalystOperatorTrade({
    mutation: {
      onSuccess: () => qc.invalidateQueries({ queryKey: getGetAnalystOperatorDayQueryKey(date) }),
    },
  });

  const deleteTrade = useDeleteAnalystOperatorTrade({
    mutation: {
      onSuccess: () => qc.invalidateQueries({ queryKey: getGetAnalystOperatorDayQueryKey(date) }),
    },
  });

  const deleteDay = useDeleteAnalystOperatorDay({
    mutation: {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListAnalystOperatorDaysQueryKey() });
        setLocation("/analista-operador");
      },
      onError: () => {
        toast({ description: "Não foi possível excluir o registro.", variant: "destructive" });
      },
    },
  });

  const flushDaySave = useCallback(async () => {
    if (saveLoopRunningRef.current) return;
    saveLoopRunningRef.current = true;

    try {
      while (saveRequestedRef.current) {
        saveRequestedRef.current = false;
        const snapshot = { ...desiredDraftRef.current };
        setReflectionSaveState("saving");

        try {
          await upsert.mutateAsync({ date, data: snapshot });
          acknowledgedDraftRef.current = snapshot;

          const latestDraftWasSaved = sameDayDraft(
            acknowledgedDraftRef.current,
            desiredDraftRef.current,
          );

          if (latestDraftWasSaved && !saveRequestedRef.current) {
            setReflectionSaveState("saved");
            setDirty(false);
            if (manualConfirmationRequestedRef.current) {
              manualConfirmationRequestedRef.current = false;
              toast({ description: "Registro salvo com sucesso." });
            }
          } else {
            setReflectionSaveState("saving");
          }
        } catch {
          saveRequestedRef.current = false;
          manualConfirmationRequestedRef.current = false;
          setReflectionSaveState("error");
          setDirty(true);
          toast({ description: "Não foi possível salvar a reflexão.", variant: "destructive" });
          break;
        }
      }
    } finally {
      saveLoopRunningRef.current = false;
    }
  }, [date, toast, upsert]);

  const requestDaySave = useCallback((manual = false) => {
    saveRequestedRef.current = true;
    if (manual) manualConfirmationRequestedRef.current = true;
    void flushDaySave();
  }, [flushDaySave]);

  const handleSave = () => {
    if (reflectionSaveTimer.current) {
      clearTimeout(reflectionSaveTimer.current);
      reflectionSaveTimer.current = null;
    }
    desiredDraftRef.current = {
      comparisonImageUrl: comparisonImage || null,
      operatorText: reflectionTextRef.current || null,
    };
    requestDaySave(true);
  };

  const scheduleReflectionSave = useCallback(() => {
    if (reflectionSaveTimer.current) clearTimeout(reflectionSaveTimer.current);

    if (sameDayDraft(acknowledgedDraftRef.current, desiredDraftRef.current)) {
      setReflectionSaveState("saved");
      setDirty(false);
      return;
    }

    setReflectionSaveState("saving");
    reflectionSaveTimer.current = setTimeout(() => {
      reflectionSaveTimer.current = null;
      if (sameDayDraft(acknowledgedDraftRef.current, desiredDraftRef.current)) {
        setReflectionSaveState("saved");
        setDirty(false);
        return;
      }
      requestDaySave();
    }, 1200);
  }, [requestDaySave]);

  const handleReflectionBlur = () => {
    if (reflectionSaveTimer.current) {
      clearTimeout(reflectionSaveTimer.current);
      reflectionSaveTimer.current = null;
    }
    if (sameDayDraft(acknowledgedDraftRef.current, desiredDraftRef.current)) {
      setReflectionSaveState("saved");
      setDirty(false);
      return;
    }
    requestDaySave();
  };

  useEffect(() => () => {
    if (reflectionSaveTimer.current) clearTimeout(reflectionSaveTimer.current);
  }, []);

  const handleComparisonImageChange = (path: string | null) => {
    setComparisonImage(path);
    setDirty(true);
    desiredDraftRef.current = {
      comparisonImageUrl: path,
      operatorText: reflectionTextRef.current || null,
    };
    requestDaySave();
  };

  if (isLoading) {
    return (
      <div className="p-8 max-w-3xl mx-auto space-y-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  const trades = day?.trades ?? [];
  const lastTrade = trades[trades.length - 1];
  const hasIncompleteLastTrade = lastTrade ? !isTradeComplete(lastTrade) : false;
  const createTradeDisabled = createTrade.isPending || hasIncompleteLastTrade;
  const createTradeTitle = hasIncompleteLastTrade
    ? "Preencha o R do Analista, o R do Operador e a justificativa."
    : "Adicionar trade";

  const handleCreateTrade = () => {
    if (hasIncompleteLastTrade) {
      toast({
        description: "Preencha o R do Analista, o R do Operador e a justificativa antes de adicionar um novo trade.",
        variant: "destructive",
      });
      return;
    }
    createTrade.mutate({ date, data: {} });
  };

  const moveTrade = async (index: number, direction: "up" | "down") => {
    const current = trades[index];
    const adjacent = trades[index + (direction === "up" ? -1 : 1)];
    if (!current || !adjacent) return;

    try {
      await Promise.all([
        updateTrade.mutateAsync({ tradeId: current.id, data: { order: adjacent.order } }),
        updateTrade.mutateAsync({ tradeId: adjacent.id, data: { order: current.order } }),
      ]);
      qc.invalidateQueries({ queryKey: getGetAnalystOperatorDayQueryKey(date) });
    } catch {
      toast({ description: "Não foi possível reorganizar os trades.", variant: "destructive" });
    }
  };
  const formattedDate = (() => {
    try { return format(parseISO(date), "EEEE, d 'de' MMMM 'de' yyyy", { locale: ptBR }); }
    catch { return date; }
  })();

  return (
    <div className="p-8 max-w-5xl mx-auto space-y-10">
      {/* Header */}
      <div className="flex items-center gap-3 border-b border-border/50 pb-6">
        <Button variant="ghost" size="icon" asChild className="-ml-2 shrink-0">
          <Link href="/analista-operador"><ArrowLeft className="h-5 w-5" /></Link>
        </Button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <Scale className="h-5 w-5 text-primary shrink-0" />
            <h1 className="text-2xl font-serif font-bold tracking-tight capitalize truncate">{formattedDate}</h1>
          </div>
          <p className="text-muted-foreground text-sm mt-0.5">Analista x Operador</p>
        </div>
        <Button
          onClick={handleSave}
          disabled={upsert.isPending}
          className="gap-2 shrink-0"
          variant={dirty ? "default" : "outline"}
        >
          <Save className="h-4 w-4" />
          {upsert.isPending ? "Salvando…" : "Salvar"}
        </Button>
        <Button
          variant="outline"
          size="icon"
          className="shrink-0 text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
          onClick={() => setConfirmDelete(true)}
          disabled={deleteDay.isPending}
          aria-label="Excluir registro do dia"
          title="Excluir registro do dia"
          data-testid="button-delete-day"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir registro?</AlertDialogTitle>
            <AlertDialogDescription>
              Todos os trades e dados deste dia serão removidos permanentemente. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-delete-cancel">Não</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => deleteDay.mutate({ date })}
              data-testid="button-delete-confirm"
            >
              Sim
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        <div className="bg-card border border-border/60 rounded-xl p-4 flex flex-col justify-center items-center text-center">
          <p className="text-xs uppercase font-bold text-muted-foreground tracking-wider mb-1">R Total do Analista</p>
          <p className="text-3xl font-serif font-semibold">{day?.analystTotalR != null ? day.analystTotalR.toFixed(1) : '-'}</p>
        </div>
        <div className="bg-card border border-border/60 rounded-xl p-4 flex flex-col justify-center items-center text-center">
          <p className="text-xs uppercase font-bold text-muted-foreground tracking-wider mb-1">R Total do Operador</p>
          <p className={cn(
            "text-3xl font-serif font-semibold",
            day?.classification === 'above' ? "text-emerald-600" :
            day?.classification === 'below' ? "text-rose-600" : "text-foreground"
          )}>
            {day?.operatorTotalR != null ? day.operatorTotalR.toFixed(1) : '-'}
          </p>
        </div>
      </div>

      {/* ─── Section 1: Comparison Image ─── */}
      <section className="space-y-4">
        <div>
          <h2 className="font-serif text-xl font-semibold flex items-center gap-2">
            <BarChart2 className="h-5 w-5 text-primary" />
            Gráfico de Comparação
          </h2>
          <p className="text-sm text-muted-foreground mt-0.5">Envie o print da análise (esquerda) e das execuções do dia (direita).</p>
        </div>

        <div className="bg-card border border-border/60 rounded-xl p-5 space-y-4 shadow-sm">
          <ImageUpload
            value={comparisonImage}
            onChange={handleComparisonImageChange}
            label="Enviar imagem do gráfico comparativo"
            className="w-full"
          />
        </div>
      </section>

      {/* ─── Section 2: Trades ─── */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-serif text-xl font-semibold flex items-center gap-2">
              <Calculator className="h-5 w-5 text-primary" />
              Comparação R por Trade
            </h2>
            <p className="text-sm text-muted-foreground mt-0.5">Mensure a divergência entre a análise e a execução</p>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="gap-2 shrink-0"
            onClick={handleCreateTrade}
            disabled={createTradeDisabled}
            title={createTradeTitle}
          >
            <Plus className="h-4 w-4" />
            Adicionar trade
          </Button>
        </div>

        {trades.length === 0 ? (
          <div
            onClick={handleCreateTrade}
            className="flex flex-col items-center gap-2 py-10 rounded-xl border-2 border-dashed border-border/50 text-muted-foreground hover:border-primary/40 hover:text-primary hover:bg-primary/5 cursor-pointer transition-colors"
          >
            <Plus className="h-7 w-7" />
            <span className="text-sm font-medium">Adicionar primeiro trade para comparar</span>
          </div>
        ) : (
          <div className="space-y-4">
            {trades.map((trade, i) => (
              <TradeCard
                key={trade.id}
                trade={trade}
                index={i}
                onUpdate={(id, data) => updateTrade.mutate({ tradeId: id, data })}
                onDelete={(id) => deleteTrade.mutate({ tradeId: id })}
                onMove={(direction) => moveTrade(i, direction)}
                canMoveUp={i > 0}
                canMoveDown={i < trades.length - 1}
              />
            ))}
            {hasIncompleteLastTrade && (
              <p className="text-center text-sm text-muted-foreground">
                Preencha o R do Analista, o R do Operador e a justificativa para adicionar um novo trade.
              </p>
            )}
            <Button
              variant="outline"
              className="w-full gap-2 border-dashed"
              onClick={handleCreateTrade}
              disabled={createTradeDisabled}
              title={createTradeTitle}
            >
              <Plus className="h-4 w-4" /> Adicionar trade
            </Button>
          </div>
        )}
      </section>

      {/* ─── Section 3: Reflexão ─── */}
      <section className="space-y-4">
        <div>
          <h2 className="font-serif text-xl font-semibold flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-primary" />
            Reflexão do Operador
          </h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Onde houve divergência entre o plano ideal e sua execução? Por que aconteceu?
          </p>
        </div>

        <div className="rounded-xl border border-border/60 bg-card p-5 shadow-sm space-y-2">
          <Textarea
            placeholder="Descreva os motivos dos desvios, emoções e aprendizados da sessão…"
            className="resize-none min-h-[140px] text-base bg-background"
            value={operatorText}
            onChange={(e) => {
              const nextText = e.target.value;
              setOperatorText(nextText);
              reflectionTextRef.current = nextText;
              desiredDraftRef.current = {
                ...desiredDraftRef.current,
                operatorText: nextText || null,
              };
              setDirty(true);
              scheduleReflectionSave();
            }}
            onBlur={handleReflectionBlur}
            aria-describedby="reflection-save-status"
            data-testid="textarea-operator-reflection"
          />
          <p
            id="reflection-save-status"
            aria-live="polite"
            data-testid="reflection-save-status"
            className={cn(
              "text-xs text-right min-h-4",
              reflectionSaveState === "error" ? "text-destructive" : "text-muted-foreground",
            )}
          >
            {reflectionSaveState === "saving" && "Salvando automaticamente…"}
            {reflectionSaveState === "saved" && "Salvo automaticamente"}
            {reflectionSaveState === "error" && "Não foi possível salvar automaticamente."}
          </p>
        </div>
      </section>

      <section>
        <Button
          onClick={handleSave}
          disabled={upsert.isPending}
          size="lg"
          className="w-full gap-2 mt-6"
        >
          <Save className="h-4 w-4" />
          {upsert.isPending ? "Salvando…" : "Salvar Registro Analista x Operador"}
        </Button>
      </section>
    </div>
  );
}
