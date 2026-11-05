import { useState } from "react";
import { useAuth } from "@workspace/replit-auth-web";
import { useUserRole } from "@/hooks/use-user-role";
import { Link, Redirect } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { BookOpen, GraduationCap, Loader2, LogIn } from "lucide-react";
import { useLoginLocal, useRegisterLocal } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { EMAIL_PASSWORD_RECOVERY_VISIBLE } from "@/lib/password-reset-api";

type Mode = "idle" | "login" | "register";

export default function Home() {
  const { isAuthenticated, isLoading, login } = useAuth();
  const { data: role, isLoading: roleLoading } = useUserRole();
  const qc = useQueryClient();

  const [mode, setMode] = useState<Mode>("idle");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const localLogin = useLoginLocal({
    mutation: {
      onSuccess: () => { qc.invalidateQueries(); window.location.reload(); },
      onError: (e: any) => setErrorMsg(e?.payload?.error ?? "Credenciais inválidas"),
    },
  });

  const localRegister = useRegisterLocal({
    mutation: {
      onSuccess: () => { qc.invalidateQueries(); window.location.reload(); },
      onError: (e: any) => setErrorMsg(e?.payload?.error ?? "Erro ao criar conta"),
    },
  });

  const busy = localLogin.isPending || localRegister.isPending;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (mode === "login") {
      localLogin.mutate({ data: { email, password } });
    } else {
      localRegister.mutate({ data: { email, password, firstName: firstName || undefined } });
    }
  };

  if (isLoading || (isAuthenticated && roleLoading)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F9F8F4]">
        <div className="flex flex-col items-center gap-4">
          <Skeleton className="h-16 w-16 rounded-2xl" />
          <Skeleton className="h-6 w-32" />
        </div>
      </div>
    );
  }

  if (isAuthenticated && role) {
    if (role === "admin") return <Redirect to="/admin" />;
    return <Redirect to="/dashboard" />;
  }

  return (
    <div className="min-h-screen bg-[#F9F8F4] flex flex-col">
      <header className="container mx-auto px-6 h-20 flex items-center justify-between">
        <div className="flex items-center gap-2 text-primary">
          <GraduationCap className="h-6 w-6" />
          <span className="font-serif font-bold text-xl text-foreground">Cursos</span>
        </div>
        <Button variant="ghost" onClick={login} className="font-medium text-foreground">
          Entrar com Replit
        </Button>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-6 -mt-10">
        <div className="max-w-3xl w-full flex flex-col items-center gap-12">
          {/* Hero */}
          <div className="text-center space-y-6">
            <div className="inline-flex items-center rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-sm text-primary font-medium">
              <BookOpen className="mr-2 h-4 w-4" />
              Sua sala de estudos pessoal
            </div>
            <h1 className="text-5xl md:text-6xl font-serif text-foreground leading-[1.1] tracking-tight">
              Aprenda no seu ritmo. <br />
              <span className="text-primary italic">Cresça todo dia.</span>
            </h1>
          </div>

          {/* Auth card */}
          <div className="w-full max-w-sm bg-white rounded-2xl border border-border/60 shadow-sm p-8 space-y-6">
            {mode === "idle" ? (
              <div className="space-y-3">
                <Button
                  size="lg"
                  className="w-full gap-2"
                  onClick={() => setMode("login")}
                >
                  <LogIn className="h-4 w-4" />
                  Entrar com e-mail
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  className="w-full"
                  onClick={() => setMode("register")}
                >
                  Criar conta
                </Button>
                <div className="relative my-2">
                  <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t border-border/60" />
                  </div>
                  <div className="relative flex justify-center text-xs text-muted-foreground bg-white px-2">
                    ou
                  </div>
                </div>
                <Button
                  size="lg"
                  variant="ghost"
                  className="w-full text-muted-foreground hover:text-foreground"
                  onClick={login}
                >
                  Entrar com Replit
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="flex items-center justify-between mb-2">
                  <h2 className="font-serif text-lg font-semibold">
                    {mode === "login" ? "Entrar" : "Criar conta"}
                  </h2>
                  <button
                    type="button"
                    className="text-xs text-muted-foreground hover:text-foreground"
                    onClick={() => { setMode("idle"); setErrorMsg(""); }}
                  >
                    Voltar
                  </button>
                </div>

                {mode === "register" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="firstName">Nome (opcional)</Label>
                    <Input
                      id="firstName"
                      placeholder="João"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      disabled={busy}
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="email">E-mail</Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="seu@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    disabled={busy}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="password">Senha</Label>
                  <Input
                    id="password"
                    type="password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    disabled={busy}
                  />
                </div>

                {mode === "login" && EMAIL_PASSWORD_RECOVERY_VISIBLE && (
                  <div className="-mt-2 text-right">
                    <Link href="/recuperar-senha" className="text-xs text-muted-foreground underline hover:text-foreground" data-testid="link-forgot-password">
                      Esqueci minha senha
                    </Link>
                  </div>
                )}

                {errorMsg && (
                  <p className="text-sm text-destructive">{errorMsg}</p>
                )}

                <Button type="submit" className="w-full gap-2" disabled={busy}>
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  {mode === "login" ? "Entrar" : "Criar conta"}
                </Button>

                <p className="text-center text-sm text-muted-foreground">
                  {mode === "login" ? (
                    <>Não tem conta?{" "}
                      <button type="button" className="underline hover:text-foreground" onClick={() => { setMode("register"); setErrorMsg(""); }}>
                        Criar agora
                      </button>
                    </>
                  ) : (
                    <>Já tem conta?{" "}
                      <button type="button" className="underline hover:text-foreground" onClick={() => { setMode("login"); setErrorMsg(""); }}>
                        Entrar
                      </button>
                    </>
                  )}
                </p>
              </form>
            )}
          </div>
        </div>
      </main>

      <div className="fixed bottom-0 left-0 w-full h-1/3 bg-gradient-to-t from-secondary/50 to-transparent pointer-events-none -z-10" />
    </div>
  );
}
