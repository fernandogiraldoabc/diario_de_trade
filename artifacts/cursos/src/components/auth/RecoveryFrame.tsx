import { Link } from "wouter";
import { GraduationCap } from "lucide-react";

export function RecoveryFrame({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <div className="min-h-[100dvh] bg-[#F9F8F4] flex flex-col">
      <header className="container mx-auto px-6 h-20 flex items-center">
        <Link href="/" className="flex items-center gap-2 text-primary hover:opacity-80 transition-opacity" data-testid="link-home">
          <GraduationCap className="h-6 w-6" />
          <span className="font-serif font-bold text-xl text-foreground">Cursos</span>
        </Link>
      </header>
      <main className="flex-1 flex items-start md:items-center justify-center px-6 pb-16">
        <div className="w-full max-w-md">
          <div className="mb-6 space-y-2">
            <h1 className="text-3xl md:text-4xl font-serif text-foreground tracking-tight">{title}</h1>
            {subtitle && <p className="text-muted-foreground">{subtitle}</p>}
          </div>
          <div className="bg-white rounded-2xl border border-border/60 shadow-sm p-8 space-y-5">{children}</div>
        </div>
      </main>
      <div className="fixed bottom-0 left-0 w-full h-1/3 bg-gradient-to-t from-secondary/50 to-transparent pointer-events-none -z-10" />
    </div>
  );
}

export function Notice({ tone, children, testId }: { tone: "info" | "error" | "success"; children: React.ReactNode; testId?: string }) {
  const cls =
    tone === "error"
      ? "border-destructive/30 bg-destructive/5 text-destructive"
      : tone === "success"
        ? "border-primary/25 bg-primary/5 text-foreground"
        : "border-border bg-secondary/50 text-foreground";
  return (
    <div role={tone === "error" ? "alert" : "status"} data-testid={testId} className={`rounded-lg border px-4 py-3 text-sm leading-relaxed ${cls}`}>
      {children}
    </div>
  );
}
