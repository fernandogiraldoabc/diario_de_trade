import { useState } from "react";
import { Expand, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export function PerformanceReportImage({ src, className }: { src: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [fit, setFit] = useState(false);
  const [width, setWidth] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  const changeZoom = (amount: number) => {
    setFit(false);
    setZoom((value) => Math.min(4, Math.max(0.25, Math.round((value + amount) * 100) / 100)));
  };

  return <Dialog open={open} onOpenChange={(value) => {
    setOpen(value);
    if (value) { setZoom(1); setFit(false); setWidth(null); setFailed(false); }
  }}>
    <DialogTrigger asChild>
      <button type="button" className="block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" aria-label="Abrir relatório de performance em tamanho real" data-testid="button-expand-performance">
        <img src={src} alt="Relatório de performance" className={className} />
        <span className="flex items-center justify-center gap-2 border-t border-border/60 bg-card px-3 py-2 text-xs font-semibold text-primary hover:bg-secondary"><Expand className="h-4 w-4" />Abrir em tamanho real</span>
      </button>
    </DialogTrigger>
    <DialogContent className="flex h-[100dvh] max-h-[100dvh] w-screen max-w-none flex-col gap-0 overflow-hidden rounded-none border-0 p-0 sm:rounded-none" data-testid="dialog-performance-full-size">
      <header className="shrink-0 border-b border-border bg-background px-4 py-3 pr-12">
        <DialogTitle className="text-base">Relatório de performance</DialogTitle>
        <DialogDescription className="mt-1 text-xs">Use a rolagem horizontal e vertical para ler o relatório completo. Feche com Esc ou no X.</DialogDescription>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button type="button" size="icon" variant="outline" className="h-8 w-8" aria-label="Diminuir zoom" disabled={zoom <= 0.25 && !fit} onClick={() => changeZoom(-0.25)}><Minus className="h-4 w-4" /></Button>
          <Button type="button" size="sm" variant={fit ? "outline" : "secondary"} onClick={() => { setFit(false); setZoom(1); }} title="Exibir um pixel da imagem por pixel de tela">Tamanho real (100%)</Button>
          <Button type="button" size="icon" variant="outline" className="h-8 w-8" aria-label="Aumentar zoom" disabled={zoom >= 4 && !fit} onClick={() => changeZoom(0.25)}><Plus className="h-4 w-4" /></Button>
          <Button type="button" size="sm" variant={fit ? "secondary" : "outline"} onClick={() => setFit(true)}>Ajustar à tela</Button>
          <span className="text-xs tabular-nums text-muted-foreground" aria-live="polite">{fit ? "Ajustado" : `${Math.round(zoom * 100)}%`}</span>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-auto bg-muted/30 p-4" tabIndex={0} aria-label="Relatório ampliado, use as setas para rolar">
        {failed ? <p role="alert" className="p-4 text-sm text-destructive">Não foi possível carregar o relatório. Feche e tente abrir novamente.</p> :
          <img key={src} src={src} alt="Relatório de performance em tamanho real" onLoad={(event) => setWidth(event.currentTarget.naturalWidth)} onError={() => setFailed(true)}
            className={fit ? "mx-auto block h-auto w-auto max-w-full max-h-full object-contain" : "mx-auto block h-auto max-w-none"}
            style={!fit && width ? { width: width * zoom } : undefined} data-testid="image-performance-full-size" />}
      </div>
    </DialogContent>
  </Dialog>;
}
