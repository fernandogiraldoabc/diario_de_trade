import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Check, Clipboard, KeyRound, Loader2, Search, ShieldCheck, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useLocation } from "wouter";
import { listPasswordAccessUsers, resetPasswordAccess, readableApiError, type PasswordAccessUser, type TemporaryPasswordResult } from "@/lib/password-access-api";

function formatExpiry(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

export default function AdminAcessos() {
  const [location] = useLocation();
  const [search, setSearch] = useState("");
  const [confirmUser, setConfirmUser] = useState<PasswordAccessUser | null>(null);
  const [secretResult, setSecretResult] = useState<TemporaryPasswordResult | null>(null);
  const [secretUser, setSecretUser] = useState<{ name: string; email: string | null } | null>(null);
  const [resettingId, setResettingId] = useState<string | null>(null);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const [actionError, setActionError] = useState("");
  const usersQuery = useQuery({
    queryKey: ["/api/admin/password-access/users"],
    queryFn: listPasswordAccessUsers,
    retry: false,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    refetchInterval: 30_000,
  });

  useEffect(() => {
    setSecretResult(null);
    setSecretUser(null);
    setConfirmUser(null);
    setCopyState("idle");
    setActionError("");
  }, [location]);

  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("pt-BR");
    if (!term) return usersQuery.data ?? [];
    return (usersQuery.data ?? []).filter((user) =>
      [user.name, user.email ?? "", user.role].some((field) => field.toLocaleLowerCase("pt-BR").includes(term)),
    );
  }, [search, usersQuery.data]);

  async function confirmReset() {
    if (!confirmUser || resettingId) return;
    const user = confirmUser;
    setConfirmUser(null);
    setActionError("");
    setSecretResult(null);
    setSecretUser(null);
    setCopyState("idle");
    setResettingId(user.id);
    try {
      const result = await resetPasswordAccess(user.id);
      setSecretResult(result);
      setSecretUser({ name: user.name, email: user.email });
      void usersQuery.refetch();
    } catch (error) {
      setActionError(readableApiError(error, "Não foi possível gerar uma senha temporária."));
    } finally {
      setResettingId(null);
    }
  }

  async function copyPassword() {
    if (!secretResult) return;
    try {
      await navigator.clipboard.writeText(secretResult.temporaryPassword);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  }

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6 lg:p-8">
      <header className="flex flex-col gap-5 border-b border-border/60 pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-primary">
            <ShieldCheck className="h-4 w-4" /> Administração
          </div>
          <h1 className="text-3xl font-serif font-bold tracking-tight">Acessos e senhas</h1>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">Contas de alunos e tutores, inclusive sem matrícula ativa.</p>
        </div>
        <div className="relative w-full md:w-72">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Buscar contas" placeholder="Buscar nome, e-mail ou perfil" value={search} onChange={(event) => setSearch(event.target.value)} className="bg-card pl-9" />
        </div>
      </header>

      <section className="rounded-lg border border-border/60 bg-card p-4 sm:p-5" aria-label="Orientação de segurança">
        <div className="flex gap-3">
          <div className="mt-0.5 rounded-md bg-primary/10 p-2 text-primary"><KeyRound className="h-4 w-4" /></div>
          <div>
            <h2 className="text-sm font-semibold">Senhas temporárias são exibidas uma única vez</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Compartilhe a senha com segurança. A pessoa deverá criar uma nova senha ao entrar.</p>
          </div>
        </div>
      </section>

      {actionError && <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">{actionError}</div>}

      {usersQuery.isLoading ? (
        <div className="space-y-2 rounded-lg border border-border/60 bg-card p-4" aria-label="Carregando contas">
          {[0, 1, 2, 3].map((item) => <Skeleton key={item} className="h-14 w-full" />)}
        </div>
      ) : usersQuery.isError ? (
        <div className="rounded-lg border border-destructive/30 bg-card p-8 text-center">
          <AlertTriangle className="mx-auto mb-3 h-6 w-6 text-destructive" />
          <p className="font-medium">Não foi possível carregar as contas.</p>
          <p className="mt-1 text-sm text-muted-foreground">{readableApiError(usersQuery.error, "Tente novamente.")}</p>
          <Button className="mt-4" variant="outline" onClick={() => void usersQuery.refetch()}>Tentar novamente</Button>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{filtered.length} {filtered.length === 1 ? "conta" : "contas"}</span>
            <span>Alunos e tutores</span>
          </div>
          <div className="overflow-hidden rounded-lg border border-border/60 bg-card">
            <div className="hidden grid-cols-[minmax(180px,1.4fr)_minmax(180px,1.4fr)_110px_150px_190px] items-center gap-4 border-b border-border/60 bg-secondary/40 px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground xl:grid">
              <span>Conta</span><span>E-mail</span><span>Perfil</span><span>Acesso</span><span className="text-right">Ação</span>
            </div>
            {filtered.length === 0 ? (
              <div className="px-6 py-16 text-center">
                <UserRound className="mx-auto mb-3 h-8 w-8 text-muted-foreground/60" />
                <p className="font-medium">{search ? "Nenhuma conta corresponde à busca." : "Nenhuma conta encontrada."}</p>
                <p className="mt-1 text-sm text-muted-foreground">As contas elegíveis aparecerão aqui.</p>
              </div>
            ) : filtered.map((user) => (
              <div key={user.id} data-testid={`row-access-${user.id}`} className="grid gap-3 border-b border-border/50 px-4 py-4 last:border-b-0 xl:grid-cols-[minmax(180px,1.4fr)_minmax(180px,1.4fr)_110px_150px_190px] xl:items-center xl:gap-4 xl:px-5">
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">{user.name || "Sem nome"}</div>
                  <div className="mt-1 truncate text-xs text-muted-foreground xl:hidden">{user.email || "Sem e-mail cadastrado"}</div>
                </div>
                <div className="hidden truncate text-sm text-muted-foreground xl:block">{user.email || "Sem e-mail cadastrado"}</div>
                <div><Badge variant="secondary" className="font-medium">{user.role === "tutor" ? "Tutor" : "Aluno"}</Badge></div>
                <div className="text-xs">
                  {user.localAccount ? (
                    <span className={user.mustChangePassword ? "text-amber-700 dark:text-amber-300" : "text-muted-foreground"}>
                      {user.mustChangePassword ? "Troca pendente" : "Conta local"}
                    </span>
                  ) : <span className="text-muted-foreground">Conta externa</span>}
                </div>
                <div className="flex flex-wrap items-center gap-2 xl:justify-end">
                  <Button size="sm" variant="outline" disabled={!user.localAccount || resettingId !== null} onClick={() => { setActionError(""); setConfirmUser(user); }} data-testid={`button-reset-${user.id}`}>
                    {resettingId === user.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <KeyRound className="mr-2 h-4 w-4" />}
                    Gerar senha
                  </Button>
                  {!user.localAccount && <span className="text-[11px] text-muted-foreground">Disponível apenas para conta local.</span>}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <AlertDialog open={!!confirmUser} onOpenChange={(open) => { if (!open && !resettingId) setConfirmUser(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Gerar nova senha temporária?</AlertDialogTitle>
            <AlertDialogDescription>
              A senha antiga e todas as sessões desta conta deixarão de funcionar. A nova senha temporária será mostrada apenas uma vez e exigirá troca no próximo acesso.
              {confirmUser && <span className="mt-2 block font-medium text-foreground">{confirmUser.name} · {confirmUser.email}</span>}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={(event) => { event.preventDefault(); void confirmReset(); }}>Confirmar e gerar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!secretResult} onOpenChange={(open) => {
        if (!open) {
          setSecretResult(null);
          setSecretUser(null);
          setCopyState("idle");
        }
      }}>
        <DialogContent className="max-w-md border-border bg-card">
          <section>
            {secretResult && (
              <>
            <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary"><KeyRound className="h-5 w-5" /></div>
            <DialogTitle className="font-serif text-xl">Senha temporária criada</DialogTitle>
            <DialogDescription className="mt-1">Copie e compartilhe com a pessoa. Esta senha não será exibida novamente.</DialogDescription>
            {secretUser && <p className="mt-3 text-sm font-medium" data-testid="text-password-target">{secretUser.name} <span className="font-normal text-muted-foreground">· {secretUser.email || "Sem e-mail cadastrado"}</span></p>}
            <div className="mt-5 rounded-md border border-border bg-muted/50 p-3">
              <div className="flex items-center gap-2">
                <code className="min-w-0 flex-1 break-all font-mono text-base font-semibold tracking-wide" data-testid="text-temporary-password">{secretResult.temporaryPassword}</code>
                <Button type="button" size="sm" variant="outline" onClick={() => void copyPassword()} aria-label="Copiar senha temporária" data-testid="button-copy-password">
                  {copyState === "copied" ? <Check className="h-4 w-4" /> : <Clipboard className="h-4 w-4" />}
                </Button>
              </div>
              <p className="mt-2 text-xs text-muted-foreground" aria-live="polite">
                {copyState === "copied" ? "Senha copiada." : copyState === "failed" ? "Não foi possível copiar. Selecione a senha para copiá-la." : "Visível somente nesta tela."}
              </p>
            </div>
            <p className="mt-4 text-xs text-muted-foreground">Expira em <time dateTime={secretResult.expiresAt}>{formatExpiry(secretResult.expiresAt)}</time>.</p>
            <Button className="mt-6 w-full" onClick={() => { setSecretResult(null); setSecretUser(null); setCopyState("idle"); }}>Fechar e apagar da tela</Button>
              </>
            )}
          </section>
        </DialogContent>
      </Dialog>
    </main>
  );
}
