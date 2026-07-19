import { useRef, useState } from "react";
import { useRequestUploadUrl } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { ImageIcon, Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface ImageUploadProps {
  value?: string | null;
  onChange: (objectPath: string | null) => void;
  disabled?: boolean;
  className?: string;
  label?: string;
}

export function ImageUpload({ value, onChange, disabled, className, label = "Enviar print" }: ImageUploadProps) {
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
        <div className="relative group rounded-xl overflow-hidden border border-border/60">
          <img
            src={imgSrc}
            alt="print"
            className="w-full object-contain max-h-[420px] bg-muted/20"
          />
          {!disabled && (
            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => inputRef.current?.click()}
                disabled={uploading}
              >
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageIcon className="h-4 w-4" />}
                Trocar
              </Button>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                onClick={() => onChange(null)}
                disabled={uploading}
              >
                <X className="h-4 w-4" />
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
