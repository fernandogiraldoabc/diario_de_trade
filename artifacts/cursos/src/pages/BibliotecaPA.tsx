import { useEffect, useMemo, useState } from "react";
import { getListPaImagesQueryKey, getListPaTagsQueryKey, useListPaImages, useListPaTags, type PaImage } from "@workspace/api-client-react";
import { AlertTriangle, ChevronLeft, ChevronRight, ImageOff, Library, RotateCcw, SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { TagPicker } from "@/components/pa/TagPicker";
import { PaImageViewer } from "@/components/pa/PaImageViewer";
import { PA_POLL_MS } from "@/lib/pa";

const PAGE_SIZE = 24;

export default function BibliotecaPA() {
  const [selected, setSelected] = useState<number[]>([]);
  const [page, setPage] = useState(1);
  const [viewing, setViewing] = useState<PaImage | null>(null);

  const tagsQ = useListPaTags({ query: { refetchInterval: PA_POLL_MS, queryKey: getListPaTagsQueryKey() } });
  const tagIds = useMemo(() => (selected.length ? [...selected].sort((a, b) => a - b).join(",") : undefined), [selected]);
  const params = { page, pageSize: PAGE_SIZE, tagIds };
  const imagesQ = useListPaImages(params, { query: { refetchInterval: PA_POLL_MS, placeholderData: (prev) => prev, queryKey: getListPaImagesQueryKey(params) } });

  const tags = tagsQ.data ?? [];
  const data = imagesQ.data;
  const total = data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  useEffect(() => {
    if (data && !imagesQ.isPlaceholderData && page > pages) setPage(pages);
  }, [data, imagesQ.isPlaceholderData, page, pages]);
  // Remove filters whose tags were deleted by another manager.
  useEffect(() => {
    if (!tagsQ.data) return;
    setSelected(current => {
      const existing = current.filter(id => tagsQ.data.some(tag => tag.id === id));
      if (existing.length === current.length) return current;
      setPage(1);
      return existing;
    });
  }, [tagsQ.data]);

  const changeTags = (ids: number[]) => { setSelected(ids); setPage(1); };

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-8 md:py-12 space-y-8">
      <header className="space-y-3 animate-in fade-in slide-in-from-bottom-2 duration-500">
        <p className="text-xs uppercase tracking-[0.2em] text-primary font-semibold">Vocabulário visual</p>
        <h1 className="text-4xl md:text-5xl font-serif font-semibold">Biblioteca de Price Action</h1>
        <p className="text-muted-foreground max-w-2xl">Padrões gráficos catalogados pela equipe. Combine tags para encontrar apenas os exemplos que reúnem todas elas.</p>
      </header>

      <section className="rounded-xl border bg-card p-4 md:p-5 space-y-3" aria-label="Filtros">
        {tagsQ.isError && (
          <div role="alert" className="text-sm text-destructive">
            Não foi possível carregar as tags.{" "}
            <Button variant="link" onClick={() => tagsQ.refetch()}>Tentar novamente</Button>
          </div>
        )}
        <div className="flex flex-col md:flex-row md:items-start gap-3">
          <div className="flex-1 min-w-0">
            <label htmlFor="pa-filter" className="text-sm font-medium mb-1.5 block">Filtrar por tags</label>
            {tagsQ.isLoading ? <Skeleton className="h-10 w-full" /> : (
              <TagPicker id="pa-filter" tags={tags} selected={selected} onChange={changeTags} placeholder="Todas as imagens" testId="filter-tags" disabled={tagsQ.isError} />
            )}
          </div>
          {selected.length > 0 && (
            <Button variant="ghost" className="md:mt-7 text-muted-foreground" onClick={() => changeTags([])} data-testid="button-clear-filters">
              <RotateCcw className="h-4 w-4 mr-2" /> Limpar filtros
            </Button>
          )}
        </div>
        <p className="text-sm text-muted-foreground" aria-live="polite" data-testid="text-result-count">
          {imagesQ.isLoading ? "Carregando..." : imagesQ.isError ? "" :
            `${total} ${total === 1 ? "imagem" : "imagens"}${selected.length ? ` com ${selected.length > 1 ? "todas as tags selecionadas" : "a tag selecionada"}` : " na biblioteca"}`}
        </p>
      </section>

      {imagesQ.isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="space-y-2"><Skeleton className="aspect-[4/3] w-full rounded-lg" /><Skeleton className="h-4 w-3/4" /></div>
          ))}
        </div>
      ) : imagesQ.isError ? (
        <State icon={AlertTriangle} title="Não foi possível carregar a biblioteca" text="Verifique sua conexão e tente novamente.">
          <Button onClick={() => imagesQ.refetch()} data-testid="button-retry"><RotateCcw className="h-4 w-4 mr-2" />Tentar novamente</Button>
        </State>
      ) : total === 0 && selected.length > 0 ? (
        <State icon={SearchX} title="Nenhuma imagem reúne todas essas tags" text="Remova uma das tags selecionadas para ampliar a busca.">
          <Button variant="outline" onClick={() => changeTags([])} data-testid="button-clear-empty">Limpar filtros</Button>
        </State>
      ) : total === 0 ? (
        <State icon={Library} title="A biblioteca ainda está vazia" text="Quando a equipe publicar os primeiros padrões, eles aparecerão aqui." />
      ) : (
        <>
          <ul className={`grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 transition-opacity ${imagesQ.isFetching && imagesQ.isPlaceholderData ? "opacity-60" : ""}`}>
            {data!.items.map((img, i) => (
              <li key={img.id} className="animate-in fade-in slide-in-from-bottom-1 duration-300" style={{ animationDelay: `${Math.min(i, 12) * 30}ms`, animationFillMode: "backwards" }}>
                <button
                  type="button"
                  onClick={() => setViewing(img)}
                  className="group w-full text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  aria-label={`Ampliar ${img.title}`}
                  data-testid={`card-pa-image-${img.id}`}
                >
                  <Thumb img={img} />
                  <p className="mt-2 text-sm font-medium line-clamp-1">{img.title}</p>
                  <p className="text-xs text-muted-foreground line-clamp-1">{img.tags.map((t) => t.name).join(" · ")}</p>
                </button>
              </li>
            ))}
          </ul>
          {pages > 1 && (
            <nav className="flex items-center justify-center gap-3" aria-label="Paginação">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} data-testid="button-prev-page"><ChevronLeft className="h-4 w-4 mr-1" />Anterior</Button>
              <span className="text-sm text-muted-foreground tabular-nums" data-testid="text-page">Página {page} de {pages}</span>
              <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)} data-testid="button-next-page">Próxima<ChevronRight className="h-4 w-4 ml-1" /></Button>
            </nav>
          )}
        </>
      )}

      <PaImageViewer image={viewing} onOpenChange={(o) => !o && setViewing(null)} />
    </div>
  );
}

export function Thumb({ img }: { img: PaImage }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="aspect-[4/3] w-full overflow-hidden rounded-lg border bg-muted relative">
      {failed ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-muted-foreground gap-1 text-xs"><ImageOff className="h-5 w-5" />Imagem indisponível</div>
      ) : (
        <img src={img.fileUrl} alt={img.title} loading="lazy" onError={() => setFailed(true)} className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
      )}
    </div>
  );
}

export function State({ icon: Icon, title, text, children }: { icon: React.ComponentType<{ className?: string }>; title: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed bg-card/60 py-16 px-6 flex flex-col items-center text-center gap-3 animate-in fade-in duration-300" data-testid="status-pa-state">
      <div className="h-12 w-12 rounded-full bg-primary/10 text-primary flex items-center justify-center"><Icon className="h-6 w-6" /></div>
      <h2 className="text-xl font-serif font-semibold">{title}</h2>
      <p className="text-sm text-muted-foreground max-w-md">{text}</p>
      {children && <div className="pt-2">{children}</div>}
    </div>
  );
}
