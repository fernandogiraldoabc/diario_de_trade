import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { KeyRound, Loader2 } from "lucide-react";
import { RecoveryFrame, Notice } from "@/components/auth/RecoveryFrame";
import { completeReset, TOKEN_RE, utf8Length } from "@/lib/password-reset-api";

function readAndEraseToken(): string | null {
  const hash = window.location.hash;
  if (hash) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  const m = /^#token=([^&]*)$/.exec(hash);
  return m && TOKEN_RE.test(m[1]) ? m[1] : null;
}

export default function RedefinirSenha() {
  const qc = useQueryClient();
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const captured = useRef(false);

  useEffect(() => {
    if (!captured.current) {
      captured.current = true;
      setToken(readAndEraseToken());
    }
    let meta = document.querySelector<HTMLMetaElement>('meta[name="referrer"]');
    const created = !meta;
    const prev = meta?.content;
    if (!meta) { meta = document.createElement("meta"); meta.name = "referrer"; document.head.appendChild(meta); }
    meta.content = "no-referrer";
    return () => {
      if (created) meta?.remove();
      else if (meta && prev !== undefined) meta.content = prev;
    };
  }, []);

  const bytes = utf8Length(password);
  const tooShort = password.length > 0 && [...password].length < 12;
  const tooLong = bytes > 72;
  const mismatch = confirm.length > 0 && confirm !== password;
  const valid = [...password].length >= 12 && !tooLong && password === confirm;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !valid || busy) return;
    setBusy(true);
    setError("");
    const r = await completeReset(token, password, confirm);
    setBusy(false);
    if (r.ok) {
      setPassword(""); setConfirm(""); setToken(null);
      setDone(r.message);
    } else {
      setError(r.error);
      if (r.status === 400 && r.error.startsWith("Link inválido")) setToken(null);
    }
  };

  const proceed = () => {
    qc.clear();
    window.location.replace(import.meta.env.BASE_URL || "/");
  };

  if (done) {
    return (
      <RecoveryFrame title="Senha redefinida">
        <Notice tone="success" testId="status-reset-done">{done}</Notice>
        <Button className="w-full" onClick={proceed} data-testid="button-continue">Continuar</Button>
      </RecoveryFrame>
    );
  }

  if (token === undefined) {
    return (
      <RecoveryFrame title="Redefinir senha">
        <Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" />
      </RecoveryFrame>
    );
  }

  if (token === null) {
    return (
      <RecoveryFrame title="Link inválido" subtitle="Este link de redefinição é inválido, expirou ou já foi utilizado.">
        {error && <Notice tone="error" testId="text-error">{error}</Notice>}
        <p className="text-sm text-muted-foreground">Solicite um novo link para continuar.</p>
        <Button asChild className="w-full">
          <Link href="/recuperar-senha" data-testid="link-new-recovery">Solicitar novo link</Link>
        </Button>
      </RecoveryFrame>
    );
  }

  return (
    <RecoveryFrame title="Redefinir senha" subtitle="Escolha uma nova senha com pelo menos 12 caracteres.">
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="new-password">Nova senha</Label>
          <Input id="new-password" type="password" autoComplete="new-password" value={password}
            onChange={(e) => setPassword(e.target.value)} disabled={busy} required data-testid="input-password" />
          {tooShort && <p className="text-xs text-destructive">Mínimo de 12 caracteres.</p>}
          {tooLong && <p className="text-xs text-destructive">Senha longa demais (máximo de 72 bytes).</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="confirm-password">Confirmar nova senha</Label>
          <Input id="confirm-password" type="password" autoComplete="new-password" value={confirm}
            onChange={(e) => setConfirm(e.target.value)} disabled={busy} required data-testid="input-confirm-password" />
          {mismatch && <p className="text-xs text-destructive">As senhas não coincidem.</p>}
        </div>
        {error && <p className="text-sm text-destructive" role="alert" data-testid="text-error">{error}</p>}
        <Button type="submit" className="w-full gap-2" disabled={!valid || busy} data-testid="button-reset">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
          Redefinir senha
        </Button>
      </form>
    </RecoveryFrame>
  );
}
