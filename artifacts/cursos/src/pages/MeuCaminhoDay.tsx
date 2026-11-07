import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, Link } from "wouter";
import {
  useGetJournalDay,
  useUpsertJournalDay,
  useCreateJournalTrade,
  useUpdateJournalTrade,
  useDeleteJournalTrade,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { getListJournalDaysQueryKey, getGetJournalDayQueryKey } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { ImageUpload } from "@/components/journal/ImageUpload";
import { ArrowLeft, Plus, Save, Trash2, TrendingUp, Star, AlertTriangle, BarChart2 } from "lucide-react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";

// ─── Trade Card ───────────────────────────────────────────────────────────────

function TradeCard({
  trade,
  index,
  onUpdate,
  onDelete,
}: {
  trade: { id: number; imageUrl?: string | null; text?: string | null; order: number };
  index: number;
  onUpdate: (id: number, data: { imageUrl?: string | null; text?: string | null }) => void;
  onDelete: (id: number) => void;
}) {
  // ── Local draft state ──────────────────────────────────────────────────────
  const [text, setText] = useState(trade.text ?? "");

  // Refs always hold the latest local values so async callbacks never close
  // over stale props. This prevents the "upload image → type → autosave
  // overwrites image with null" data-loss bug.
  const textRef = useRef(text);
  const imageUrlRef = useRef<string | null>(trade.imageUrl ?? null);

  useEffect(() => { textRef.current = text; }, [text]);

  // Seed draft from server only when the trade identity changes (new trade id)
  const seededId = useRef<number | null>(null);
  useEffect(() => {
    if (seededId.current !== trade.id) {
      seededId.current = trade.id;
      setText(trade.text ?? "");
      textRef.current = trade.text ?? "";
      imageUrlRef.current = trade.imageUrl ?? null;
    }
  }, [trade.id, trade.text, trade.imageUrl]);

  // ── Debounced text auto-save (1.5 s after last keystroke) ─────────────────
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleTextSave = useCallback((newText: string) => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => {
      // Use the ref — never the closed-over prop — so the current imageUrl is sent
      onUpdate(trade.id, { imageUrl: imageUrlRef.current, text: newText });
    }, 1500);
  }, [trade.id, onUpdate]);

  useEffect(() => () => { if (debounceTimer.current) clearTimeout(debounceTimer.current); }, []);

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setText(val);
    textRef.current = val;
    scheduleTextSave(val);
  };

  // Immediate flush on blur
  const handleBlur = () => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    onUpdate(trade.id, { imageUrl: imageUrlRef.current, text: textRef.current });
  };

  // ── Image handler — update ref first, then persist ─────────────────────────
  const handleImageChange = (path: string | null) => {
    imageUrlRef.current = path;
    // Cancel any pending text-only autosave and send a full save with both values
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    onUpdate(trade.id, { imageUrl: path, text: textRef.current });
  };

  return (
    <div className="bg-card border border-border/60 rounded-xl overflow-hidden shadow-sm">
      <div className="flex items-center justify-between px-4 py-3 border-b border-border/40 bg-secondary/20">
        <span className="text-sm font-semibold text-muted-foreground">Trade #{index + 1}</span>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7 text-muted-foreground hover:text-destructive"
          onClick={() => onDelete(trade.id)}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
      <div className="p-4 space-y-3">
        <ImageUpload
          value={trade.imageUrl}
          onChange={handleImageChange}
          label="Enviar print do trade"
        />
        <Textarea
          placeholder="Observações sobre este trade…"
          className="resize-none min-h-[80px] bg-background"
          value={text}
          onChange={handleTextChange}
          onBlur={handleBlur}
        />
      </div>
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function MeuCaminhoDay({ params }: { params: { date: string } }) {
  const { date } = params;
  const [, setLocation] = useLocation();
  const qc = useQueryClient();
  const { toast } = useToast();

  const { data: day, isLoading } = useGetJournalDay(date);

  // Local form state for the day-level fields
  const [bestOfDay, setBestOfDay] = useState("");
  const [worstOfDay, setWorstOfDay] = useState("");
  const [perfImage, setPerfImage] = useState<string | null>(null);
  const [perfText, setPerfText] = useState("");
  const [dirty, setDirty] = useState(false);

  // Seed from server once loaded
  const seeded = useRef(false);
  useEffect(() => {
    if (day && !seeded.current) {
      seeded.current = true;
      setBestOfDay(day.bestOfDay ?? "");
      setWorstOfDay(day.worstOfDay ?? "");
      setPerfImage(day.performanceImageUrl ?? null);
      setPerfText(day.performanceText ?? "");
    }
  }, [day]);

  const upsert = useUpsertJournalDay({
    mutation: {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListJournalDaysQueryKey() });
        qc.invalidateQueries({ queryKey: getGetJournalDayQueryKey(date) });
        setDirty(false);
        toast({ description: "Dia salvo com sucesso." });
      },
    },
  });

  const createTrade = useCreateJournalTrade({
    mutation: {
      onSuccess: () => qc.invalidateQueries({ queryKey: getGetJournalDayQueryKey(date) }),
    },
  });

  const updateTrade = useUpdateJournalTrade({
    mutation: {
      onSuccess: () => qc.invalidateQueries({ queryKey: getGetJournalDayQueryKey(date) }),
    },
  });

  const deleteTrade = useDeleteJournalTrade({
    mutation: {
      onSuccess: () => qc.invalidateQueries({ queryKey: getGetJournalDayQueryKey(date) }),
    },
  });

  const handleSave = () => {
    upsert.mutate({
      date,
      data: {
        bestOfDay: bestOfDay || null,
        worstOfDay: worstOfDay || null,
        performanceImageUrl: perfImage || null,
        performanceText: perfText || null,
      },
    });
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
  const formattedDate = (() => {
    try { return format(parseISO(date), "EEEE, d 'de' MMMM 'de' yyyy", { locale: ptBR }); }
    catch { return date; }
  })();

  return (
    <div className="p-8 max-w-3xl mx-auto space-y-10">
      {/* Header */}
      <div className="flex items-center gap-3 border-b border-border/50 pb-6">
        <Button variant="ghost" size="icon" asChild className="-ml-2 shrink-0">
          <Link href="/meu-caminho"><ArrowLeft className="h-5 w-5" /></Link>
        </Button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-primary shrink-0" />
            <h1 className="text-2xl font-serif font-bold tracking-tight capitalize truncate">{formattedDate}</h1>
          </div>
          <p className="text-muted-foreground text-sm mt-0.5">Meu Caminho</p>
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
      </div>

      {/* ─── Section 1: Trades ─── */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-serif text-xl font-semibold">Trades executados</h2>
            <p className="text-sm text-muted-foreground mt-0.5">Adicione um print e suas observações para cada trade.</p>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="gap-2 shrink-0"
            onClick={() => createTrade.mutate({ date, data: {} })}
            disabled={createTrade.isPending}
          >
            <Plus className="h-4 w-4" />
            Adicionar trade
          </Button>
        </div>

        {trades.length === 0 ? (
          <div
            onClick={() => createTrade.mutate({ date, data: {} })}
            className="flex flex-col items-center gap-2 py-10 rounded-xl border-2 border-dashed border-border/50 text-muted-foreground hover:border-primary/40 hover:text-primary hover:bg-primary/5 cursor-pointer transition-colors"
          >
            <Plus className="h-7 w-7" />
            <span className="text-sm font-medium">Adicionar primeiro trade</span>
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
              />
            ))}
            <Button
              variant="outline"
              className="w-full gap-2 border-dashed"
              onClick={() => createTrade.mutate({ date, data: {} })}
              disabled={createTrade.isPending}
            >
              <Plus className="h-4 w-4" /> Adicionar trade
            </Button>
          </div>
        )}
      </section>

      {/* ─── Section 2: Performance Report ─── */}
      <section className="space-y-4">
        <div>
          <h2 className="font-serif text-xl font-semibold flex items-center gap-2">
            <BarChart2 className="h-5 w-5 text-primary" />
            Relatório de performance
          </h2>
          <p className="text-sm text-muted-foreground mt-0.5">Print do relatório do dia + suas observações.</p>
        </div>

        <div className="bg-card border border-border/60 rounded-xl p-5 space-y-4 shadow-sm">
          <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100" data-testid="performance-date-upload-notice">
            Antes de enviar: deixe a data do relatório e o campo “Resultado Total” visíveis no print. Selecione apenas o dia deste registro, não um período com vários dias.
          </p>
          <ImageUpload
            value={perfImage}
            fullSizePreview
            onChange={(path) => { setPerfImage(path); setDirty(true); }}
            label="Enviar print do relatório de performance"
          />
          <Textarea
            placeholder="Observações sobre o desempenho do dia…"
            className="resize-none min-h-[100px] bg-background"
            value={perfText}
            onChange={(e) => { setPerfText(e.target.value); setDirty(true); }}
          />
        </div>
      </section>

      {/* ─── Section 3: Reflection ─── */}
      <section className="space-y-4">
        <div>
          <h2 className="font-serif text-xl font-semibold">Reflexão do dia</h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Preencha com atenção — esta é a parte mais importante do seu registro.
          </p>
        </div>

        <div className="grid gap-4">
          {/* Best */}
          <div className={cn(
            "rounded-xl border-2 p-5 space-y-3 transition-colors",
            bestOfDay ? "border-emerald-300 bg-emerald-50/40" : "border-border/60 bg-card"
          )}>
            <label className="flex items-center gap-2 font-semibold text-base">
              <Star className={cn("h-5 w-5", bestOfDay ? "text-emerald-600" : "text-muted-foreground")} />
              O que fiz de <span className="text-emerald-700">melhor</span> hoje
            </label>
            <Textarea
              placeholder="Descreva sua maior conquista ou acerto do dia…"
              className={cn(
                "resize-none min-h-[120px] text-base border-0 bg-transparent p-0 focus-visible:ring-0 focus-visible:ring-offset-0",
                "placeholder:text-muted-foreground/60"
              )}
              value={bestOfDay}
              onChange={(e) => { setBestOfDay(e.target.value); setDirty(true); }}
            />
          </div>

          {/* Worst */}
          <div className={cn(
            "rounded-xl border-2 p-5 space-y-3 transition-colors",
            worstOfDay ? "border-rose-300 bg-rose-50/40" : "border-border/60 bg-card"
          )}>
            <label className="flex items-center gap-2 font-semibold text-base">
              <AlertTriangle className={cn("h-5 w-5", worstOfDay ? "text-rose-600" : "text-muted-foreground")} />
              O que fiz de <span className="text-rose-700">pior</span> hoje
            </label>
            <Textarea
              placeholder="Seja honesto — o que pode melhorar amanhã?"
              className={cn(
                "resize-none min-h-[120px] text-base border-0 bg-transparent p-0 focus-visible:ring-0 focus-visible:ring-offset-0",
                "placeholder:text-muted-foreground/60"
              )}
              value={worstOfDay}
              onChange={(e) => { setWorstOfDay(e.target.value); setDirty(true); }}
            />
          </div>
        </div>

        {/* Prominent save at bottom */}
        <Button
          onClick={handleSave}
          disabled={upsert.isPending}
          size="lg"
          className="w-full gap-2 mt-2"
        >
          <Save className="h-4 w-4" />
          {upsert.isPending ? "Salvando…" : "Salvar registro do dia"}
        </Button>
      </section>
    </div>
  );
}
