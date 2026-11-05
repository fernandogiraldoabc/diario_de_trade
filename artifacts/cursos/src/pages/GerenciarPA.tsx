import { useEffect, useRef, useState } from "react";
import {
  getListPaImagesQueryKey, getListPaTagsQueryKey,
  useCreatePaImage, useCreatePaTag, useDeletePaImage, useDeletePaTag, useListPaImages, useListPaTags,
  useRequestPaUpload, useUpdatePaImage, useUpdatePaTag,
  type PaImage, type PaTag,
} from "@workspace/api-client-react";
import { AlertTriangle, ChevronLeft, ChevronRight, ImagePlus, Images, Pencil, Plus, RotateCcw, Tags, Trash2, Upload, X } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { TagPicker } from "@/components/pa/TagPicker";
import { PaImageViewer } from "@/components/pa/PaImageViewer";
import { State, Thumb } from "@/pages/BibliotecaPA";
import { PA_ACCEPTED, PA_POLL_MS, apiErrorMessage, formatBytes, formatDate, putWithProgress, useInvalidatePa, validatePaFile, type PaContentType } from "@/lib/pa";

export default function GerenciarPA() {
  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 md:py-12 space-y-8">
      <header className="space-y-3 animate-in fade-in slide-in-from-bottom-2 duration-500">
        <p className="text-xs uppercase tracking-[0.2em] text-primary font-semibold">Curadoria</p>
        <h1 className="text-4xl md:text-5xl font-serif font-semibold">Gerenciar Price Action</h1>
        <p className="text-muted-foreground max-w-2xl">Defina o vocabulário de tags e publique exemplos. Tudo o que for salvo aqui aparece imediatamente na biblioteca de todos os alunos.</p>
      </header>
      <Tabs defaultValue="images">
        <TabsList className="mb-6">
          <TabsTrigger value="images" data-testid="tab-images"><Images className="h-4 w-4 mr-2" />Imagens</TabsTrigger>
          <TabsTrigger value="tags" data-testid="tab-tags"><Tags className="h-4 w-4 mr-2" />Tags</TabsTrigger>
        </TabsList>
        <TabsContent value="images"><ImagesTab /></TabsContent>
        <TabsContent value="tags"><TagsTab /></TabsContent>
      </Tabs>
    </div>
  );
}

/* ------------------------------ TAGS ------------------------------ */

function TagsTab() {
  const { toast } = useToast();
  const invalidate = useInvalidatePa();
  const tagsQ = useListPaTags({ query: { refetchInterval: PA_POLL_MS, queryKey: getListPaTagsQueryKey() } });
  const [editing, setEditing] = useState<PaTag | "new" | null>(null);
  const [deleting, setDeleting] = useState<PaTag | null>(null);
  const del = useDeletePaTag({
    mutation: {
      onSuccess: () => { invalidate(); toast({ title: "Tag excluída" }); setDeleting(null); },
      onError: (e) => toast({ variant: "destructive", title: "Não foi possível excluir", description: apiErrorMessage(e, "Tente novamente.") }),
    },
  });
  const tags = [...(tagsQ.data ?? [])].sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground" data-testid="text-tag-count">{tagsQ.data ? `${tags.length} ${tags.length === 1 ? "tag" : "tags"}` : ""}</p>
        <Button onClick={() => setEditing("new")} data-testid="button-new-tag"><Plus className="h-4 w-4 mr-2" />Nova tag</Button>
      </div>
      {tagsQ.isLoading ? (
        <div className="space-y-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}</div>
      ) : tagsQ.isError ? (
        <State icon={AlertTriangle} title="Erro ao carregar tags" text="Não conseguimos buscar as tags agora.">
          <Button onClick={() => tagsQ.refetch()} data-testid="button-retry-tags"><RotateCcw className="h-4 w-4 mr-2" />Tentar novamente</Button>
        </State>
      ) : tags.length === 0 ? (
        <State icon={Tags} title="Nenhuma tag criada" text="Tags são o vocabulário da biblioteca. Crie a primeira, por exemplo 'Pivô de alta' ou 'Falso rompimento'.">
          <Button onClick={() => setEditing("new")}><Plus className="h-4 w-4 mr-2" />Criar primeira tag</Button>
        </State>
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {tags.map((t) => (
            <li key={t.id} className="flex items-start gap-3 p-4" data-testid={`row-tag-${t.id}`}>
              <div className="flex-1 min-w-0">
                <p className="font-medium">{t.name}</p>
                <p className="text-sm text-muted-foreground line-clamp-2">{t.definition || <span className="italic">Sem definição</span>}</p>
              </div>
              <Button variant="ghost" size="icon" aria-label={`Editar ${t.name}`} onClick={() => setEditing(t)} data-testid={`button-edit-tag-${t.id}`}><Pencil className="h-4 w-4" /></Button>
              <Button variant="ghost" size="icon" aria-label={`Excluir ${t.name}`} className="text-destructive hover:text-destructive" onClick={() => setDeleting(t)} data-testid={`button-delete-tag-${t.id}`}><Trash2 className="h-4 w-4" /></Button>
            </li>
          ))}
        </ul>
      )}
      <TagDialog target={editing} onClose={() => setEditing(null)} />
      <ConfirmDelete
        open={!!deleting}
        title={`Excluir a tag "${deleting?.name ?? ""}"?`}
        text="Esta ação não pode ser desfeita. Se houver imagens usando esta tag, o servidor pode recusar a exclusão."
        pending={del.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && del.mutate({ id: deleting.id })}
      />
    </div>
  );
}

function TagDialog({ target, onClose }: { target: PaTag | "new" | null; onClose: () => void }) {
  const { toast } = useToast();
  const invalidate = useInvalidatePa();
  const [name, setName] = useState("");
  const [definition, setDefinition] = useState("");
  const [error, setError] = useState<string | null>(null);
  const isNew = target === "new";

  useEffect(() => {
    if (target) {
      setName(target === "new" ? "" : target.name);
      setDefinition(target === "new" ? "" : target.definition);
      setError(null);
    }
  }, [target]);

  const opts = {
    mutation: {
      onSuccess: () => { invalidate(); toast({ title: isNew ? "Tag criada" : "Tag atualizada" }); onClose(); },
      onError: (e: unknown) => setError(apiErrorMessage(e, "Não foi possível salvar a tag.")),
    },
  };
  const create = useCreatePaTag(opts);
  const update = useUpdatePaTag(opts);
  const pending = create.isPending || update.isPending;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return setError("Informe o nome da tag.");
    if (n.length > 100) return setError("O nome pode ter no máximo 100 caracteres.");
    if (definition.length > 3000) return setError("A definição pode ter no máximo 3000 caracteres.");
    setError(null);
    const data = { name: n, definition: definition.trim() };
    if (isNew) create.mutate({ data });
    else if (target) update.mutate({ id: target.id, data });
  };

  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && !pending && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle className="font-serif">{isNew ? "Nova tag" : "Editar tag"}</DialogTitle>
            <DialogDescription>Um nome curto e, se quiser, uma definição que ajude o aluno a reconhecer o padrão.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="tag-name">Nome</Label>
            <Input id="tag-name" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} autoFocus data-testid="input-tag-name" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tag-def">Definição <span className="text-muted-foreground font-normal">(opcional)</span></Label>
            <Textarea id="tag-def" rows={5} value={definition} maxLength={3000} onChange={(e) => setDefinition(e.target.value)} data-testid="input-tag-definition" />
            <p className="text-xs text-muted-foreground text-right tabular-nums">{definition.length}/3000</p>
          </div>
          {error && <p role="alert" className="text-sm text-destructive" data-testid="text-tag-error">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose} disabled={pending}>Cancelar</Button>
            <Button type="submit" disabled={pending} data-testid="button-save-tag">{pending ? "Salvando..." : "Salvar"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------ IMAGES ------------------------------ */

const MANAGE_PAGE_SIZE = 24;

function ImagesTab() {
  const { toast } = useToast();
  const invalidate = useInvalidatePa();
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<PaImage | "new" | null>(null);
  const [deleting, setDeleting] = useState<PaImage | null>(null);
  const [viewing, setViewing] = useState<PaImage | null>(null);
  const tagsQ = useListPaTags({ query: { refetchInterval: PA_POLL_MS, queryKey: getListPaTagsQueryKey() } });
  const params = { page, pageSize: MANAGE_PAGE_SIZE };
  const imagesQ = useListPaImages(params, { query: { refetchInterval: PA_POLL_MS, placeholderData: (p) => p, queryKey: getListPaImagesQueryKey(params) } });
  const del = useDeletePaImage({
    mutation: {
      onSuccess: () => { invalidate(); toast({ title: "Imagem excluída" }); setDeleting(null); },
      onError: (e) => toast({ variant: "destructive", title: "Não foi possível excluir", description: apiErrorMessage(e, "Tente novamente.") }),
    },
  });
  const total = imagesQ.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / MANAGE_PAGE_SIZE));
  useEffect(() => { if (imagesQ.data && page > pages) setPage(pages); }, [imagesQ.data, page, pages]);
  const noTags = tagsQ.isSuccess && tagsQ.data.length === 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground" data-testid="text-image-count">{imagesQ.data ? `${total} ${total === 1 ? "imagem" : "imagens"}` : ""}</p>
        <Button onClick={() => setEditing("new")} disabled={!tagsQ.isSuccess || noTags} data-testid="button-new-image"><ImagePlus className="h-4 w-4 mr-2" />Nova imagem</Button>
      </div>
      {noTags && <p className="text-sm rounded-lg border border-primary/30 bg-primary/5 p-3">Crie ao menos uma tag na aba Tags antes de publicar imagens.</p>}
      {tagsQ.isError && <div role="alert" className="text-sm text-destructive">Não foi possível carregar as tags. <Button variant="link" onClick={() => tagsQ.refetch()}>Tentar novamente</Button></div>}
      {imagesQ.isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="aspect-[4/3] w-full" />)}</div>
      ) : imagesQ.isError ? (
        <State icon={AlertTriangle} title="Erro ao carregar imagens" text="Não conseguimos buscar as imagens agora.">
          <Button onClick={() => imagesQ.refetch()} data-testid="button-retry-images"><RotateCcw className="h-4 w-4 mr-2" />Tentar novamente</Button>
        </State>
      ) : total === 0 ? (
        <State icon={Images} title="Nenhuma imagem publicada" text="Envie o primeiro exemplo gráfico e associe as tags que o descrevem." />
      ) : (
        <>
          <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {imagesQ.data!.items.map((img) => (
              <li key={img.id} className="rounded-xl border bg-card p-2 flex flex-col" data-testid={`card-manage-image-${img.id}`}>
                <button type="button" className="group rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => setViewing(img)} aria-label={`Ampliar ${img.title}`}>
                  <Thumb img={img} />
                </button>
                <p className="mt-2 px-1 text-sm font-medium line-clamp-1">{img.title}</p>
                <p className="px-1 text-xs text-muted-foreground line-clamp-1">{img.tags.map((t) => t.name).join(" · ")}</p>
                <div className="mt-auto pt-2 flex items-center justify-between px-1">
                  <span className="text-[11px] text-muted-foreground">{formatDate(img.createdAt)}</span>
                  <div className="flex">
                    <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Editar ${img.title}`} onClick={() => setEditing(img)} data-testid={`button-edit-image-${img.id}`}><Pencil className="h-4 w-4" /></Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" aria-label={`Excluir ${img.title}`} onClick={() => setDeleting(img)} data-testid={`button-delete-image-${img.id}`}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          {pages > 1 && (
            <nav className="flex items-center justify-center gap-3" aria-label="Paginação">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}><ChevronLeft className="h-4 w-4 mr-1" />Anterior</Button>
              <span className="text-sm text-muted-foreground tabular-nums">Página {page} de {pages}</span>
              <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Próxima<ChevronRight className="h-4 w-4 ml-1" /></Button>
            </nav>
          )}
        </>
      )}
      <ImageDialog target={editing} tags={tagsQ.data ?? []} onClose={() => setEditing(null)} />
      <PaImageViewer image={viewing} onOpenChange={(o) => !o && setViewing(null)} />
      <ConfirmDelete
        open={!!deleting}
        title={`Excluir "${deleting?.title ?? ""}"?`}
        text="A imagem sairá da biblioteca de todos os alunos. Esta ação não pode ser desfeita."
        pending={del.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && del.mutate({ id: deleting.id })}
      />
    </div>
  );
}

function ImageDialog({ target, tags, onClose }: { target: PaImage | "new" | null; tags: PaTag[]; onClose: () => void }) {
  const { toast } = useToast();
  const invalidate = useInvalidatePa();
  const isNew = target === "new";
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [tagIds, setTagIds] = useState<number[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const requestUpload = useRequestPaUpload();
  const create = useCreatePaImage();
  const update = useUpdatePaImage();

  useEffect(() => {
    if (!target) return;
    setTitle(target === "new" ? "" : target.title);
    setDescription(target === "new" ? "" : target.description);
    setTagIds(target === "new" ? [] : target.tags.map((t) => t.id));
    setFile(null); setFileError(null); setError(null); setProgress(null); setBusy(false);
  }, [target]);

  useEffect(() => {
    if (!file) { setPreview(null); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const pick = (f: File | undefined) => {
    if (!f) return;
    const err = validatePaFile(f);
    setFileError(err);
    setFile(err ? null : f);
    if (inputRef.current) inputRef.current.value = "";
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;
    const t = title.trim();
    if (!t) return setError("Informe um título.");
    if (t.length > 200) return setError("O título pode ter no máximo 200 caracteres.");
    if (description.length > 5000) return setError("A descrição pode ter no máximo 5000 caracteres.");
    if (tagIds.length === 0) return setError("Selecione pelo menos uma tag.");
    if (isNew && !file) return setError("Escolha uma imagem para enviar.");
    setError(null); setBusy(true);
    try {
      let uploadId: string | undefined;
      if (file) {
        setProgress(0);
        const up = await requestUpload.mutateAsync({ data: { contentType: file.type as PaContentType, size: file.size } });
        await putWithProgress(up.uploadURL, file, setProgress);
        uploadId = up.uploadId;
      }
      const base = { title: t, description: description.trim(), tagIds };
      if (isNew) await create.mutateAsync({ data: { ...base, uploadId: uploadId! } });
      else await update.mutateAsync({ id: (target as PaImage).id, data: uploadId ? { ...base, uploadId } : base });
      invalidate();
      toast({ title: isNew ? "Imagem publicada" : "Imagem atualizada" });
      onClose();
    } catch (err) {
      setError(err instanceof Error && !(err as { data?: unknown }).data ? err.message : apiErrorMessage(err, "Não foi possível salvar a imagem."));
      setProgress(null);
    } finally {
      setBusy(false);
    }
  };

  const current = target && target !== "new" ? target : null;
  const shown = preview ?? current?.fileUrl ?? null;

  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-2xl max-h-[94dvh] overflow-y-auto">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle className="font-serif">{isNew ? "Nova imagem" : "Editar imagem"}</DialogTitle>
            <DialogDescription>JPEG, PNG ou WebP com até 10 MB.{!isNew && " Envie um arquivo apenas se quiser substituir a imagem atual."}</DialogDescription>
          </DialogHeader>

          <div
            className={`relative rounded-xl border-2 border-dashed transition-colors ${drag ? "border-primary bg-primary/5" : fileError ? "border-destructive" : "border-border"}`}
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); if (!busy) pick(e.dataTransfer.files[0]); }}
          >
            {shown ? (
              <div className="p-2">
                <img src={shown} alt="Pré-visualização" className="max-h-64 w-full object-contain rounded-lg bg-muted" data-testid="img-upload-preview" />
                <div className="flex flex-wrap items-center gap-2 pt-2 text-xs text-muted-foreground">
                  <span className="truncate flex-1 min-w-0">{file ? `${file.name} · ${formatBytes(file.size)}` : "Imagem atual"}</span>
                  <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => inputRef.current?.click()} data-testid="button-replace-file"><Upload className="h-3.5 w-3.5 mr-1.5" />{file ? "Trocar" : "Substituir"}</Button>
                  {file && <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => setFile(null)} data-testid="button-clear-file"><X className="h-3.5 w-3.5 mr-1" />Remover</Button>}
                </div>
              </div>
            ) : (
              <button type="button" onClick={() => inputRef.current?.click()} disabled={busy} className="w-full py-10 flex flex-col items-center gap-2 text-sm text-muted-foreground rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" data-testid="button-pick-file">
                <Upload className="h-6 w-6 text-primary" />
                <span><span className="text-foreground font-medium">Clique para escolher</span> ou arraste uma imagem</span>
              </button>
            )}
            <input ref={inputRef} type="file" accept={PA_ACCEPTED.join(",")} className="sr-only" tabIndex={-1} onChange={(e) => pick(e.target.files?.[0])} data-testid="input-file" />
          </div>
          {fileError && <p role="alert" className="text-sm text-destructive" data-testid="text-file-error">{fileError}</p>}
          {progress !== null && (
            <div className="space-y-1" aria-live="polite">
              <Progress value={progress} aria-label="Progresso do envio" />
              <p className="text-xs text-muted-foreground tabular-nums">{progress < 100 ? `Enviando imagem... ${progress}%` : "Imagem enviada. Salvando..."}</p>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="img-title">Título</Label>
            <Input id="img-title" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} disabled={busy} data-testid="input-image-title" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="img-desc">Descrição <span className="text-muted-foreground font-normal">(opcional)</span></Label>
            <Textarea id="img-desc" rows={4} value={description} maxLength={5000} onChange={(e) => setDescription(e.target.value)} disabled={busy} data-testid="input-image-description" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="img-tags">Tags</Label>
            <TagPicker id="img-tags" tags={tags} selected={tagIds} onChange={setTagIds} disabled={busy} testId="image-tags" placeholder="Selecione ao menos uma tag" />
          </div>
          {error && <p role="alert" className="text-sm text-destructive" data-testid="text-image-error">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>Cancelar</Button>
            <Button type="submit" disabled={busy} data-testid="button-save-image">{busy ? "Salvando..." : isNew ? "Publicar" : "Salvar"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ConfirmDelete({ open, title, text, pending, onCancel, onConfirm }: { open: boolean; title: string; text: string; pending: boolean; onCancel: () => void; onConfirm: () => void }) {
  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && !pending && onCancel()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="font-serif">{title}</AlertDialogTitle>
          <AlertDialogDescription>{text}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            disabled={pending}
            onClick={(e) => { e.preventDefault(); onConfirm(); }}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            data-testid="button-confirm-delete"
          >
            {pending ? "Excluindo..." : "Excluir"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
