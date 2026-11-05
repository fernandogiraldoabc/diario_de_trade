import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, KeyRound, Loader2, LogOut, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@workspace/replit-auth-web";
import { useLocation } from "wouter";
import { changeTemporaryPassword, logoutLocal, passwordCharacterCount, readableApiError, utf8PasswordBytes } from "@/lib/password-access-api";

interface PasswordFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
}

function PasswordField({ id, label, value, onChange, disabled }: PasswordFieldProps) {
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input id={id} type={revealed ? "text" : "password"} autoComplete="new-password" value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled} required className="pr-11" />
        <button type="button" className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => setRevealed((visible) => !visible)} aria-label={revealed ? `Ocultar ${label.toLocaleLowerCase("pt-BR")}` : `Mostrar ${label.toLocaleLowerCase("pt-BR")}`} aria-pressed={revealed}>
          {revealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}

export default function TrocarSenha() {
  const { user, isLoading } = useAuth();
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pending, setPending] = useState<"change" | "logout" | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const characters = passwordCharacterCount(password);
  const bytes = utf8PasswordBytes(password);
  const valid = characters >= 12 && bytes <= 72 && password === confirmPassword;
  const mismatch = confirmPassword.length > 0 && confirmPassword !== password;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || pending) return;
    setPending("change");
    setError("");
    try {
      const message = await changeTemporaryPassword(password, confirmPassword);
      setPassword("");
      setConfirmPassword("");
      setSuccess(message);
      queryClient.clear();
      window.location.replace(import.meta.env.BASE_URL || "/");
    } catch (caught) {
      setError(readableApiError(caught, "Não foi possível atualizar sua senha."));
    } finally {
      setPending(null);
    }
  }

  async function signOut() {
    if (pending) return;
    setPending("logout");
    setError("");
    try {
      await logoutLocal();
      queryClient.clear();
      window.location.replace(import.meta.env.BASE_URL || "/");
    } catch (caught) {
      setError(readableApiError(caught, "Não foi possível sair da conta."));
      setPending(null);
    }
  }

  if (isLoading) {
    return <main className="flex min-h-[100dvh] items-center justify-center bg-background p-5"><div className="w-full max-w-md space-y-4 rounded-xl border border-border/60 bg-card p-8"><Skeleton className="h-8 w-48" /><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div></main>;
  }

  if (!user) {
    return (
      <main className="flex min-h-[100dvh] items-center justify-center bg-background p-5">
        <section className="w-full max-w-md rounded-xl border border-border/60 bg-card p-7 shadow-sm">
          <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary"><ShieldCheck className="h-5 w-5" /></div>
          <h1 className="text-2xl font-serif font-bold">Sessão encerrada</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Entre novamente. Se a senha temporária expirou, solicite ao administrador uma nova senha de acesso.</p>
          <Button className="mt-5 w-full" onClick={() => setLocation("/")}>Ir para o início</Button>
        </section>
      </main>
    );
  }

  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-background px-4 py-8">
      <section className="w-full max-w-md overflow-hidden rounded-xl border border-border/70 bg-card shadow-md">
        <div className="border-b border-border/60 bg-secondary/35 px-7 py-6">
          <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground"><KeyRound className="h-5 w-5" /></div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">Ação necessária</p>
          <h1 className="mt-1 text-2xl font-serif font-bold tracking-tight">Crie sua nova senha</h1>
          <p className="mt-2 text-sm text-muted-foreground">Por segurança, troque a senha temporária antes de continuar.</p>
        </div>
        <div className="p-7">
          <form onSubmit={submit} className="space-y-4">
            <PasswordField id="new-temporary-password" label="Nova senha" value={password} onChange={setPassword} disabled={pending !== null} />
            <PasswordField id="confirm-temporary-password" label="Confirmar nova senha" value={confirmPassword} onChange={setConfirmPassword} disabled={pending !== null} />
            <div className="space-y-1 text-xs text-muted-foreground" aria-live="polite">
              <p className={password.length > 0 && characters < 12 ? "text-destructive" : ""}>Mínimo de 12 caracteres ({characters}/12).</p>
              <p className={bytes > 72 ? "text-destructive" : ""}>Máximo de 72 bytes UTF-8 ({bytes}/72 bytes).</p>
              {mismatch && <p className="text-destructive">As senhas não coincidem.</p>}
            </div>
            {error && <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{error}</p>}
            {success && <p role="status" className="text-sm text-primary">{success}</p>}
            <Button type="submit" className="w-full gap-2" disabled={!valid || pending !== null}>
              {pending === "change" ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
              {pending === "change" ? "Salvando..." : "Salvar nova senha"}
            </Button>
          </form>
          <div className="my-5 h-px bg-border/70" />
          <Button type="button" variant="ghost" className="w-full gap-2 text-muted-foreground" disabled={pending !== null} onClick={() => void signOut()}>
            {pending === "logout" ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
            Sair desta conta
          </Button>
        </div>
      </section>
    </main>
  );
}
