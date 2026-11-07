import { useRef, useState } from "react";
import { useRequestUploadUrl } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { ImageIcon, Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { PerformanceReportImage } from "./PerformanceReportImage";

interface ImageUploadProps {
  value?: string | null;
  onChange: (objectPath: string | null) => void;
  disabled?: boolean;
  className?: string;
  label?: string;
  fullSizePreview?: boolean;
}

export function ImageUpload({ value, onChange, disabled, className, label = "Enviar print", fullSizePreview = false }: ImageUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const requestUrl = useRequestUploadUrl();

  const handleFile = async (file: File) => {
    if (!file.type.startsWith("image/")) return;
    setUploading(true);
    try {
      const { uploadURL, objectPath } = await requestUrl.mutateAsync({
        data: { name: file.name, size: file.size, contentType: file.type },
      });
      const res = await fetch(uploadURL, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });
      if (!res.ok) throw new Error("Upload failed");
      onChange(objectPath);
    } catch {
      // silently ignore
    } finally {
      setUploading(false);
    }
  };

  const imgSrc = value
    ? value.startsWith("/objects/")
      ? `/api/storage/objects/${value.replace(/^\/objects\//, "")}`
      : value
    : null;

  return (
    <div className={cn("relative", className)}>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        disabled={disabled || uploading}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFile(f);
          e.target.value = "";
        }}
      />

      {imgSrc ? (
        <div className="image-upload-container relative group rounded-xl overflow-hidden border border-border/60 transition-shadow focus-within:ring-2 focus-within:ring-primary/20">
          {fullSizePreview ? <PerformanceReportImage src={imgSrc} className="w-full object-contain max-h-[420px] bg-muted/20" /> : <img
            src={imgSrc}
            alt="print"
            className="w-full object-contain max-h-[420px] bg-muted/20"
          />}
          {!disabled && (
            <div
              className="image-upload-actions absolute top-3 right-3 flex translate-y-1 items-center gap-1 rounded-full border border-white/70 bg-white/85 p-1 opacity-0 shadow-sm backdrop-blur-sm transition-all duration-200 focus-within:translate-y-0 focus-within:opacity-100 group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:translate-y-0 group-focus-within:opacity-100 dark:border-white/15 dark:bg-black/60"
              aria-label="Ações da imagem"
              role="group"
            >
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-8 w-8 rounded-full text-foreground hover:bg-primary/10 hover:text-primary dark:text-white dark:hover:bg-white/15"
                onClick={() => inputRef.current?.click()}
                disabled={uploading}
                aria-label="Trocar imagem"
                title="Trocar imagem"
              >
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageIcon className="h-4 w-4" />}
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-8 w-8 rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive dark:text-white/75 dark:hover:bg-destructive/20 dark:hover:text-red-300"
                onClick={() => onChange(null)}
                disabled={uploading}
                aria-label="Remover imagem"
                title="Remover imagem"
              >
                <X className="h-4 w-4" strokeWidth={1.8} />
              </Button>
            </div>
          )}
        </div>
      ) : (
        !disabled && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className={cn(
              "w-full flex flex-col items-center gap-2 py-8 rounded-xl border-2 border-dashed border-border/60",
              "text-muted-foreground hover:border-primary/50 hover:text-primary hover:bg-primary/5 transition-colors",
              "cursor-pointer"
            )}
          >
            {uploading
              ? <Loader2 className="h-7 w-7 animate-spin" />
              : <ImageIcon className="h-7 w-7" />}
            <span className="text-sm font-medium">{uploading ? "Enviando…" : label}</span>
          </button>
        )
      )}
    </div>
  );
}
