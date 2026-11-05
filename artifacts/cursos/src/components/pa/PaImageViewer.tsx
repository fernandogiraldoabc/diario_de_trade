import type { PaImage } from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { formatDate } from "@/lib/pa";

export function PaImageViewer({ image, onOpenChange }: { image: PaImage | null; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={!!image} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl w-[calc(100vw-1.5rem)] p-0 overflow-hidden gap-0 max-h-[94dvh] flex flex-col" data-testid="dialog-pa-image">
        {image && (
          <>
            <div className="bg-foreground/[0.92] flex items-center justify-center min-h-[200px] flex-1 overflow-auto">
              <img src={image.fileUrl} alt={image.title} className="max-h-[68dvh] w-auto max-w-full object-contain" data-testid="img-pa-enlarged" />
            </div>
            <div className="p-5 md:p-6 space-y-3 overflow-y-auto border-t">
              <div className="flex flex-wrap items-baseline justify-between gap-2 pr-6">
                <DialogTitle className="font-serif text-2xl" data-testid="text-pa-dialog-title">{image.title}</DialogTitle>
                <span className="text-xs text-muted-foreground">Atualizada em {formatDate(image.updatedAt)}</span>
              </div>
              <DialogDescription asChild>
                <p className="text-sm leading-relaxed text-foreground/80 whitespace-pre-line" data-testid="text-pa-dialog-description">
                  {image.description || "Sem descrição."}
                </p>
              </DialogDescription>
              <ul className="flex flex-wrap gap-1.5 pt-1">
                {image.tags.map((t) => (
                  <li key={t.id} title={t.definition || undefined} className="rounded-full border border-primary/25 bg-primary/5 text-primary px-3 py-1 text-xs font-medium">
                    {t.name}
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
