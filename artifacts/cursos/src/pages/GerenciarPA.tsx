import { useEffect, useMemo, useRef, useState } from "react";
import {
  getListPaImagesQueryKey, getListPaTagsQueryKey,
  useCreatePaImage, useCreatePaTag, useDeletePaImage, useDeletePaTag, useListPaImages, useListPaTags,
  useRequestPaUpload, useUpdatePaImage, useUpdatePaTag,
  type PaImage, type PaTag,
} from "@workspace/api-client-react";
import { AlertTriangle, ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ImagePlus, Images, Pencil, Plus, RotateCcw, Search, Tags, Trash2, Upload, X } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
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
    <div className="max-w-[90rem] mx-auto px-4 md:px-8 py-5 md:py-7 space-y-5">
      <header className="space-y-1.5 animate-in fade-in slide-in-from-bottom-2 duration-500">
        <p className="text-xs uppercase tracking-[0.2em] text-primary font-semibold">Curadoria</p>
        <h1 className="text-3xl md:text-4xl font-serif font-semibold">Gerenciar Price Action</h1>
        <p className="text-sm text-muted-foreground max-w-3xl">Defina o vocabulário de tags e publique exemplos. Tudo o que for salvo aqui aparece imediatamente na biblioteca de todos os alunos.</p>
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
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const del = useDeletePaTag({
    mutation: {
      onSuccess: () => { invalidate(); toast({ title: "Tag excluída" }); setDeleting(null); },
      onError: (e) => setDeleteError(`${apiErrorMessage(e, "Não foi possível excluir esta tag.")} Se ela estiver associada a imagens, remova-a dos exemplos antes de tentar novamente.`),
    },
  });
  const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
  const tags = useMemo(() => {
    const term = normalize(search.trim());
    return [...(tagsQ.data ?? [])]
      .filter((tag) => !term || normalize(`${tag.name} ${tag.definition}`).includes(term))
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" }) * (sortDirection === "asc" ? 1 : -1));
  }, [tagsQ.data, search, sortDirection]);
  const totalTags = tagsQ.data?.length ?? 0;

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="relative w-full sm:max-w-md">
            <Search aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar tag ou definição" aria-label="Buscar tags por nome ou definição" className="h-9 pl-9 pr-9" data-testid="input-search-tags" />
            {search && <button type="button" onClick={() => setSearch("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-sm p-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="Limpar busca" data-testid="button-clear-tag-search"><X className="h-3.5 w-3.5" /></button>}
          </div>
          <p className="shrink-0 text-xs text-muted-foreground tabular-nums" data-testid="text-tag-count">{tagsQ.data ? `${tags.length} de ${totalTags} ${totalTags === 1 ? "tag" : "tags"}` : ""}</p>
        </div>
        <Button className="h-9 shrink-0" onClick={() => setEditing("new")} data-testid="button-new-tag"><Plus className="h-4 w-4 mr-2" />Nova tag</Button>
      </div>
      {tagsQ.isLoading ? (
        <div className="space-y-1.5">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-11 w-full" />)}</div>
      ) : tagsQ.isError ? (
        <State icon={AlertTriangle} title="Erro ao carregar tags" text="Não conseguimos buscar as tags agora.">
          <Button onClick={() => tagsQ.refetch()} data-testid="button-retry-tags"><RotateCcw className="h-4 w-4 mr-2" />Tentar novamente</Button>
        </State>
      ) : totalTags === 0 ? (
        <State icon={Tags} title="Nenhuma tag criada" text="Tags são o vocabulário da biblioteca. Crie a primeira, por exemplo 'Pivô de alta' ou 'Falso rompimento'.">
          <Button onClick={() => setEditing("new")}><Plus className="h-4 w-4 mr-2" />Criar primeira tag</Button>
        </State>
      ) : (
        tags.length === 0 ? (
          <div className="rounded-lg border border-dashed bg-card/60 px-4 py-8 text-center">
            <Search className="mx-auto mb-2 h-5 w-5 text-muted-foreground" />
            <p className="font-medium">Nenhum resultado</p>
            <p className="mt-1 text-sm text-muted-foreground">Tente outro termo ou limpe a busca.</p>
            <Button variant="link" className="mt-1 h-auto" onClick={() => setSearch("")}>Limpar busca</Button>
          </div>
        ) : (
          <div className="max-h-[min(66vh,680px)] overflow-auto rounded-lg border bg-card" data-testid="tag-list-scroll">
            <table className="w-full table-fixed border-collapse text-left">
              <thead className="sticky top-0 z-10 bg-muted/95 text-xs uppercase tracking-wide text-muted-foreground backdrop-blur">
                <tr className="border-b">
                  <th scope="col" aria-sort={sortDirection === "asc" ? "ascending" : "descending"} className="w-[29%] px-2.5 py-2 sm:px-4">
                    <button type="button" onClick={() => setSortDirection((d) => d === "asc" ? "desc" : "asc")} className="inline-flex items-center gap-1.5 font-semibold hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm" aria-label={`Ordenar por nome ${sortDirection === "asc" ? "decrescente" : "crescente"}`} aria-pressed={sortDirection === "desc"} data-testid="button-sort-tags">
                      Tag {sortDirection === "asc" ? <ArrowUp className="h-3.5 w-3.5" /> : <ArrowDown className="h-3.5 w-3.5" />}
                    </button>
                  </th>
                  <th scope="col" className="px-2.5 py-2 sm:px-4">Descrição</th>
                  <th scope="col" className="w-[88px] px-2 py-2 text-right sm:w-[112px] sm:px-3">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {tags.map((t) => (
                  <tr key={t.id} className="group/row h-12 hover:bg-muted/35" data-testid={`row-tag-${t.id}`}>
                    <th scope="row" className="break-words px-2.5 py-2 text-sm font-bold leading-tight sm:px-4">{t.name}</th>
                    <td className="relative min-w-0 px-2.5 py-2 sm:px-4">
                      {t.definition.trim() ? (
                        <div className="group/definition relative min-w-0">
                          <TagDefinition name={t.name} definition={t.definition} testId={`button-definition-${t.id}`} />
                        </div>
                      ) : <span className="text-sm italic text-muted-foreground">Sem definição</span>}
                    </td>
                    <td className="px-2 py-1.5 sm:px-3">
                      <div className="flex justify-end gap-0.5">
                        <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Editar ${t.name}`} onClick={() => setEditing(t)} data-testid={`button-edit-tag-${t.id}`}><Pencil className="h-4 w-4" /></Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" aria-label={`Excluir ${t.name}`} onClick={() => { setDeleteError(null); setDeleting(t); }} data-testid={`button-delete-tag-${t.id}`}><Trash2 className="h-4 w-4" /></Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
      <TagDialog target={editing} onClose={() => setEditing(null)} />
      <ConfirmDelete
        open={!!deleting}
        title={`Excluir a tag "${deleting?.name ?? ""}"?`}
        text="Esta ação não pode ser desfeita. Tags associadas a imagens não podem ser excluídas; remova a associação nos exemplos primeiro."
        pending={del.isPending}
        error={deleteError}
        onCancel={() => setDeleting(null)}
        onConfirm={() => { if (deleting) del.mutate({ id: deleting.id }); }}
      />
    </div>
  );
}

function TagDefinition({ name, definition, testId }: { name: string; definition: string; testId: string }) {
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearClose = () => { if (closeTimer.current) clearTimeout(closeTimer.current); };
  const show = () => { clearClose(); setOpen(true); };
  const scheduleClose = () => { clearClose(); closeTimer.current = setTimeout(() => setOpen(false), 150); };
  useEffect(() => () => { if (closeTimer.current) clearTimeout(closeTimer.current); }, []);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="block w-full truncate rounded-sm text-left text-sm text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={`Ver definição completa de ${name}`}
          onMouseEnter={show}
          onMouseLeave={scheduleClose}
          onFocus={(event) => { if (event.currentTarget.matches(":focus-visible")) show(); }}
          onBlur={scheduleClose}
          data-testid={testId}
        >
          {definition}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
        onMouseEnter={clearClose}
        onMouseLeave={scheduleClose}
        onFocus={clearClose}
        onBlur={scheduleClose}
        tabIndex={0}
        aria-label={`Definição de ${name}`}
        className="max-h-[min(18rem,var(--radix-popover-content-available-height))] w-[min(32rem,calc(100vw-2rem))] overflow-y-auto overscroll-contain whitespace-pre-wrap break-words p-3 text-sm leading-relaxed"
      >
        {definition}
      </PopoverContent>
    </Popover>
  );
}

function TagDialog({ target, onClose }: { target: PaTag | "new" | null; onClose: () => void }) {
  const { toast } = useToast();
  const invalidate = useInvalidatePa();
  const [name, setName] = useState("");
  const [definition, setDefinition] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; definition?: string }>({});
  const createAnotherRef = useRef(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const isNew = target === "new";

  useEffect(() => {
    if (target) {
      setName(target === "new" ? "" : target.name);
      setDefinition(target === "new" ? "" : target.definition);
      setError(null);
      setFieldErrors({});
      createAnotherRef.current = false;
    }
  }, [target]);

  const opts = {
    mutation: {
      onSuccess: () => {
        invalidate();
        toast({ title: isNew ? "Tag criada" : "Tag atualizada" });
        if (isNew && createAnotherRef.current) {
          setName("");
          setDefinition("");
          setError(null);
          setFieldErrors({});
          createAnotherRef.current = false;
          requestAnimationFrame(() => nameRef.current?.focus());
        } else onClose();
      },
      onError: (e: unknown) => {
        createAnotherRef.current = false;
        setError(apiErrorMessage(e, "Não foi possível salvar a tag."));
      },
    },
  };
  const create = useCreatePaTag(opts);
  const update = useUpdatePaTag(opts);
  const pending = create.isPending || update.isPending;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    createAnotherRef.current = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("data-testid") === "button-save-create-another";
    const n = name.trim();
    const nextFieldErrors: { name?: string; definition?: string } = {};
    if (!n) nextFieldErrors.name = "Informe o nome da tag.";
    else if (n.length > 100) nextFieldErrors.name = "O nome pode ter no máximo 100 caracteres.";
    if (definition.length > 3000) nextFieldErrors.definition = "A definição pode ter no máximo 3000 caracteres.";
    setFieldErrors(nextFieldErrors);
    if (Object.keys(nextFieldErrors).length) return;
    setError(null);
    const data = { name: n, definition: definition.trim() };
    if (isNew) create.mutate({ data });
    else if (target) update.mutate({ id: target.id, data });
  };

  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && !pending && onClose()}>
      <DialogContent className="sm:max-w-lg max-h-[92dvh] overflow-y-auto">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle className="font-serif">{isNew ? "Nova tag" : "Editar tag"}</DialogTitle>
            <DialogDescription>Um nome curto e, se quiser, uma definição que ajude o aluno a reconhecer o padrão.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="tag-name">Nome</Label>
            <Input ref={nameRef} id="tag-name" disabled={pending} value={name} maxLength={100} onChange={(e) => { setName(e.target.value); setFieldErrors((prev) => ({ ...prev, name: undefined })); }} autoFocus aria-invalid={!!fieldErrors.name} aria-describedby={fieldErrors.name ? "tag-name-error" : undefined} data-testid="input-tag-name" />
            {fieldErrors.name && <p id="tag-name-error" className="text-sm text-destructive" data-testid="text-tag-name-error">{fieldErrors.name}</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tag-def">Definição <span className="text-muted-foreground font-normal">(opcional)</span></Label>
            <Textarea id="tag-def" disabled={pending} rows={5} value={definition} maxLength={3000} onChange={(e) => { setDefinition(e.target.value); setFieldErrors((prev) => ({ ...prev, definition: undefined })); }} aria-invalid={!!fieldErrors.definition} aria-describedby={fieldErrors.definition ? "tag-definition-error" : undefined} data-testid="input-tag-definition" />
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              {fieldErrors.definition ? <p id="tag-definition-error" className="text-destructive" data-testid="text-tag-definition-error">{fieldErrors.definition}</p> : <span>Até 3000 caracteres</span>}
              <p className="text-right tabular-nums">{definition.length}/3000</p>
            </div>
          </div>
          {error && <p role="alert" className="text-sm text-destructive" data-testid="text-tag-error">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose} disabled={pending}>Cancelar</Button>
            <Button type="submit" disabled={pending} onClick={() => { createAnotherRef.current = false; }} data-testid="button-save-tag">{pending ? "Salvando..." : "Salvar"}</Button>
            {isNew && <Button type="submit" variant="outline" disabled={pending} onClick={() => { createAnotherRef.current = true; }} data-testid="button-save-create-another">{pending ? "Salvando..." : "Salvar e criar outra"}</Button>}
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

function ConfirmDelete({ open, title, text, pending, error, onCancel, onConfirm }: { open: boolean; title: string; text: string; pending: boolean; error?: string | null; onCancel: () => void; onConfirm: () => void }) {
  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && !pending && onCancel()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="font-serif">{title}</AlertDialogTitle>
          <AlertDialogDescription>{text}</AlertDialogDescription>
        </AlertDialogHeader>
        {error && <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive" data-testid="text-tag-delete-error">{error}</p>}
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
