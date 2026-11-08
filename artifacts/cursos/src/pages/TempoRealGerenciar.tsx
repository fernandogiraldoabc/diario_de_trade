import { useCallback, useState } from "react";
import { Link } from "wouter";
import { useIsMutating } from "@tanstack/react-query";
import { useGetRtCatalog, getGetRtCatalogQueryKey } from "@workspace/api-client-react";
import { AlertCircle, ArrowLeft, FolderCog } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CategoryManager } from "@/components/tempo-real/CategoryManager";
import { EventManager } from "@/components/tempo-real/EventManager";
import { errorMessage, useUnsavedGuard } from "@/lib/tempo-real";

export default function TempoRealGerenciar() {
  const catalog = useGetRtCatalog({ query: { queryKey: getGetRtCatalogQueryKey() } });
  const [catDirty, setCatDirty] = useState(false);
  const [evDirty, setEvDirty] = useState(false);
  const onCatDirty = useCallback((d: boolean) => setCatDirty(d), []);
  const onEvDirty = useCallback((d: boolean) => setEvDirty(d), []);
  const saving = useIsMutating({ predicate: (m) => /Rt(Category|Event)$/.test(String(m.options.mutationKey?.[0] ?? "")) }) > 0;
  useUnsavedGuard(catDirty || evDirty, "Há alterações não salvas no catálogo. Sair mesmo assim?", saving);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:py-8 comparison-enter">
      <header className="mb-6 border-b border-border pb-5">
        <Link href="/tempo-real" className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground" data-testid="link-rt-back">
          <ArrowLeft className="h-4 w-4" /> Tempo real
        </Link>
        <h1 className="flex items-center gap-2 text-3xl font-bold"><FolderCog className="h-6 w-6 text-primary" /> Gerenciar eventos</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Catálogo compartilhado entre tutores e administradores. Alterar um evento não muda registros já feitos: cada registro guarda a versão vigente quando foi salvo.
        </p>
      </header>
      {catalog.isLoading ? (
        <div className="grid gap-5 lg:grid-cols-[20rem_1fr]"><Skeleton className="h-64" /><Skeleton className="h-96" /></div>
      ) : catalog.isError || !catalog.data ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
          <AlertCircle className="h-4 w-4 text-destructive" />
          <span className="flex-1">{errorMessage(catalog.error, "Não foi possível carregar o catálogo.")}</span>
          <Button size="sm" variant="outline" onClick={() => void catalog.refetch()}>Tentar novamente</Button>
        </div>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[20rem_1fr]">
          <CategoryManager categories={catalog.data.categories} onDirtyChange={onCatDirty} />
          <EventManager events={catalog.data.events} categories={catalog.data.categories} onDirtyChange={onEvDirty} />
        </div>
      )}
    </div>
  );
}
