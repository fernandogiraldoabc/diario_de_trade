import { useQueryClient } from "@tanstack/react-query";
import { getListPaImagesQueryKey, getListPaTagsQueryKey } from "@workspace/api-client-react";

export const PA_ACCEPTED = ["image/jpeg", "image/png", "image/webp"] as const;
export type PaContentType = (typeof PA_ACCEPTED)[number];
export const PA_MAX_BYTES = 10 * 1024 * 1024;
export const PA_POLL_MS = 60_000;

export function validatePaFile(file: File): string | null {
  if (!(PA_ACCEPTED as readonly string[]).includes(file.type)) {
    return "Formato não suportado. Envie uma imagem JPEG, PNG ou WebP.";
  }
  if (file.size <= 0) return "O arquivo está vazio.";
  if (file.size > PA_MAX_BYTES) {
    return `A imagem tem ${formatBytes(file.size)}. O limite é 10 MB.`;
  }
  return null;
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1).replace(".", ",")} KB`;
  return `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}

export function apiErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === "object") {
    const data = (err as { data?: unknown }).data;
    if (data && typeof data === "object" && typeof (data as { error?: unknown }).error === "string") {
      return (data as { error: string }).error;
    }
  }
  return fallback;
}

export function putWithProgress(url: string, file: File, onProgress: (pct: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.timeout = 120_000;
    xhr.setRequestHeader("Content-Type", file.type);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) { onProgress(100); resolve(); }
      else reject(new Error(`Falha no envio da imagem (código ${xhr.status}).`));
    };
    xhr.onerror = () => reject(new Error("Falha de conexão durante o envio da imagem."));
    xhr.onabort = () => reject(new Error("Envio cancelado."));
    xhr.ontimeout = () => reject(new Error("O envio demorou demais. Verifique sua conexão e tente novamente."));
    xhr.send(file);
  });
}

export function useInvalidatePa() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: getListPaTagsQueryKey() });
    qc.invalidateQueries({ queryKey: getListPaImagesQueryKey() });
  };
}

export function formatDate(iso: string) {
  try {
    return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
  } catch { return iso; }
}
