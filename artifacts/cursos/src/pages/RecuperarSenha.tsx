import { useEffect, useState } from "react";
import { Link } from "wouter";
import { useAuth } from "@workspace/replit-auth-web";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Loader2, Mail } from "lucide-react";
import { RecoveryFrame, Notice } from "@/components/auth/RecoveryFrame";
import { fetchResetStatus, requestOwnReset, requestReset } from "@/lib/password-reset-api";

type Status = "loading" | "available" | "unavailable" | "error";

export default function RecuperarSenha() {
  const { user, isAuthenticated, isLoading } = useAuth();
  const [status, setStatus] = useState<Status>("loading");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");

  const loadStatus = () => {
    setStatus("loading");
    fetchResetStatus().then((s) => setStatus(s === null ? "error" : s.available ? "available" : "unavailable"));
  };

  useEffect(() => { loadStatus(); }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (status !== "available" || busy) return;
    setBusy(true);
    setError("");
    const r = isAuthenticated ? await requestOwnReset() : await requestReset(email.trim());
    setBusy(false);
    if (r.ok) setSent(r.message);
    else {
      setError(r.error);
      if (r.status === 503) setStatus("unavailable");
    }
  };

  const disabled = status !== "available" || busy;

  return (
    <RecoveryFrame
      title="Recuperar senha"
      subtitle={isAuthenticated ? "Enviaremos um link de redefinição para o e-mail da sua conta." : "Informe o e-mail da sua conta para receber um link de redefinição."}
    >
      {isLoading || status === "loading" ? (
        <div className="space-y-3">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : sent ? (
        <div className="space-y-4">
          <Notice tone="success" testId="status-request-sent">{sent}</Notice>
          <Button asChild variant="outline" className="w-full">
            <Link href={isAuthenticated ? "/dashboard" : "/"} data-testid="link-back">Voltar</Link>
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          {status === "unavailable" && (
            <Notice tone="info" testId="status-unavailable">
              O envio de e-mails de recuperação não está disponível no momento. Se você já recebeu um link, ele continua válido até expirar.
            </Notice>
          )}
          {status === "error" && (
            <Notice tone="error" testId="status-error">
              Não foi possível verificar o serviço de recuperação.{" "}
              <button type="button" className="underline font-medium" onClick={loadStatus} data-testid="button-retry-status">Tentar novamente</button>
            </Notice>
          )}

          <Notice tone="info" testId="admin-recovery-alternative">
            Alunos e tutores também podem solicitar uma senha temporária ao administrador da plataforma.
            Após entrar com ela, será necessário criar uma nova senha antes de continuar.
          </Notice>

          <div className="space-y-1.5">
            <Label htmlFor="email">E-mail</Label>
            {isAuthenticated ? (
              <Input id="email" value={user?.email ?? "E-mail não cadastrado"} readOnly disabled className="bg-muted/50" data-testid="text-account-email" />
            ) : (
              <Input id="email" type="email" placeholder="seu@email.com" value={email} maxLength={254} autoComplete="email"
                onChange={(e) => setEmail(e.target.value)} required disabled={disabled} data-testid="input-email" />
            )}
          </div>

          {error && <p className="text-sm text-destructive" role="alert" data-testid="text-error">{error}</p>}

          <Button type="submit" className="w-full gap-2" disabled={disabled || (isAuthenticated && !user?.email)} data-testid="button-send">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
            Enviar link
          </Button>

          <p className="text-center text-sm text-muted-foreground">
            <Link href={isAuthenticated ? "/dashboard" : "/"} className="underline hover:text-foreground" data-testid="link-cancel">
              {isAuthenticated ? "Voltar ao início" : "Voltar para o login"}
            </Link>
          </p>
        </form>
      )}
    </RecoveryFrame>
  );
}
