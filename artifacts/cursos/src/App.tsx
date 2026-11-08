import { AppLayout } from "@/components/layout/Shell";
import { Route, Switch, Redirect, Router as WouterRouter } from "wouter";
import { EMAIL_PASSWORD_RECOVERY_VISIBLE } from "@/lib/password-reset-api";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { AdminRoute } from "@/components/layout/AdminRoute";
import { TutorRoute } from "@/components/layout/TutorRoute";
import { PaManagerRoute } from "@/components/layout/PaManagerRoute";
import BibliotecaPA from "@/pages/BibliotecaPA";
import GerenciarPA from "@/pages/GerenciarPA";
import TempoReal from "@/pages/TempoReal";
import TempoRealGerenciar from "@/pages/TempoRealGerenciar";
import Home from "@/pages/Home";
import Dashboard from "@/pages/Dashboard";
import Catalog from "@/pages/Catalog";
import CourseDetail from "@/pages/CourseDetail";
import Learn from "@/pages/Learn";
import AdminDashboard from "@/pages/admin/AdminDashboard";
import AdminCourses from "@/pages/admin/AdminCourses";
import AdminCourseEditor from "@/pages/admin/AdminCourseEditor";
import AdminStudents from "@/pages/admin/AdminStudents";
import AdminStudentProgress from "@/pages/admin/AdminStudentProgress";
import MeuCaminho from "@/pages/MeuCaminho";
import MeuCaminhoDay from "@/pages/MeuCaminhoDay";
import AdminStudentJournal from "@/pages/admin/AdminStudentJournal";
import AdminStudentJournalDay from "@/pages/admin/AdminStudentJournalDay";
import TutorDashboard from "@/pages/tutor/TutorDashboard";
import TutorStudentJournal from "@/pages/tutor/TutorStudentJournal";
import TutorStudentJournalDay from "@/pages/tutor/TutorStudentJournalDay";
import AnalystOperator from "@/pages/AnalystOperator";
import AnalystOperatorDay from "@/pages/AnalystOperatorDay";
import ComparativoSemanal from "@/pages/ComparativoSemanal";
import AdminAnalystOperator from "@/pages/admin/AdminAnalystOperator";
import AdminAnalystOperatorDay from "@/pages/admin/AdminAnalystOperatorDay";
import AdminAcessos from "@/pages/admin/AdminAcessos";
import TutorAnalystOperator from "@/pages/tutor/TutorAnalystOperator";
import TutorAnalystOperatorDay from "@/pages/tutor/TutorAnalystOperatorDay";
import WinfutChart from "@/pages/WinfutChart";
import RecuperarSenha from "@/pages/RecuperarSenha";
import RedefinirSenha from "@/pages/RedefinirSenha";
import TrocarSenha from "@/pages/TrocarSenha";
import NotFound from "@/pages/not-found";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { setUnauthorizedHandler } from "@workspace/api-client-react";
import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import type { AuthUserEnvelope } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function UnauthorizedHandler() {
  const [, setLocation] = useLocation();
  useEffect(() => {
    setUnauthorizedHandler(() => {
      queryClient.clear();
      setLocation("/");
    });
    return () => setUnauthorizedHandler(null);
  }, [setLocation]);
  return null;
}

function AuthGate() {
  const [location, setLocation] = useLocation();
  const [sessionNotice, setSessionNotice] = useState("");
  const authQuery = useQuery({
    queryKey: ["/api/auth/user"],
    queryFn: async () => {
      const response = await fetch("/api/auth/user", { credentials: "include", cache: "no-store" });
      if (!response.ok) {
        const error = new Error(`HTTP ${response.status}`) as Error & { status: number };
        error.status = response.status;
        throw error;
      }
      return response.json() as Promise<AuthUserEnvelope>;
    },
    retry: false,
    staleTime: 10_000,
    refetchOnWindowFocus: true,
    refetchInterval: 30_000,
  });
  const user = authQuery.data?.user ?? null;
  const previousIdentity = useRef<string | null | undefined>(undefined);
  const isPublic = location === "/" || location === "/recuperar-senha" || location === "/redefinir-senha";
  const errorStatus = (authQuery.error as (Error & { status?: number }) | null)?.status;

  useEffect(() => {
    if (!authQuery.isSuccess) return;
    const identity = user?.id ?? null;
    if (previousIdentity.current !== undefined && previousIdentity.current !== identity) {
      void queryClient.cancelQueries({ predicate: (query) => query.queryKey[0] !== "/api/auth/user" });
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== "/api/auth/user" });
    }
    previousIdentity.current = identity;
  }, [authQuery.isSuccess, user?.id]);

  useEffect(() => {
    if (user?.mustChangePassword && location !== "/trocar-senha") {
      setLocation("/trocar-senha");
    }
  }, [user?.mustChangePassword, location, setLocation]);

  useEffect(() => {
    if (location === "/trocar-senha" && errorStatus === 401) {
      setSessionNotice("Sua sessão expirou. Entre novamente; se a senha temporária venceu, peça ao administrador uma nova.");
      setLocation("/");
    }
  }, [location, errorStatus, setLocation]);

  if (user?.mustChangePassword) return <TrocarSenha />;

  if (authQuery.isLoading) {
    return (
      <main className="flex min-h-[100dvh] items-center justify-center bg-background p-5" aria-label="Verificando acesso">
        <div className="w-full max-w-md space-y-4 rounded-xl border border-border/60 bg-card p-7">
          <Skeleton className="h-8 w-44" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      </main>
    );
  }

  if (authQuery.isError && errorStatus !== 401 && !isPublic) {
    return (
      <main className="flex min-h-[100dvh] items-center justify-center bg-background p-5">
        <section className="w-full max-w-md rounded-xl border border-border/60 bg-card p-7 text-center">
          <h1 className="text-xl font-serif font-bold">Não foi possível verificar seu acesso</h1>
          <p className="mt-2 text-sm text-muted-foreground">Sua área protegida não foi carregada. Verifique a conexão e tente novamente.</p>
          <Button className="mt-5" onClick={() => void authQuery.refetch()}>Tentar novamente</Button>
        </section>
      </main>
    );
  }

  return (
    <>
      {sessionNotice && location === "/" && (
        <div role="status" className="border-b border-primary/20 bg-primary/5 px-4 py-3 text-center text-sm text-foreground">
          {sessionNotice}
          <button className="ml-3 underline underline-offset-2" onClick={() => setSessionNotice("")}>Dispensar</button>
        </div>
      )}
      <Router key={user?.id ?? "signed-out"} />
    </>
  );
}

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/recuperar-senha">
        {EMAIL_PASSWORD_RECOVERY_VISIBLE ? <RecuperarSenha /> : <Redirect to="/" />}
      </Route>
      <Route path="/redefinir-senha">
        {EMAIL_PASSWORD_RECOVERY_VISIBLE ? <RedefinirSenha /> : <Redirect to="/" />}
      </Route>
      <Route path="/trocar-senha" component={TrocarSenha} />
      
      {/* App Routes wrapped in Layout */}
      <Route path="/(.*)">
        {(params) => (
          <AppLayout>
            <Switch>
              <ProtectedRoute path="/dashboard" component={Dashboard} />
              <ProtectedRoute path="/courses" component={Catalog} />
              <ProtectedRoute path="/courses/:courseId" component={CourseDetail} />
              <ProtectedRoute path="/learn/:enrollmentId" component={Learn} />
              <ProtectedRoute path="/meu-caminho" component={MeuCaminho} />
              <ProtectedRoute path="/meu-caminho/:date" component={MeuCaminhoDay} />
              <ProtectedRoute path="/analista-operador" component={AnalystOperator} />
              <ProtectedRoute path="/analista-operador/:date" component={AnalystOperatorDay} />
              <ProtectedRoute path="/comparativo-semanal" component={ComparativoSemanal} />
              <ProtectedRoute path="/grafico-winfut" component={WinfutChart} />
              <ProtectedRoute path="/biblioteca-pa" component={BibliotecaPA} />
              <PaManagerRoute path="/gerenciar-pa" component={GerenciarPA} />
              <PaManagerRoute path="/tempo-real/gerenciar" component={TempoRealGerenciar} />
              <ProtectedRoute path="/tempo-real" component={TempoReal} />

              <AdminRoute path="/admin" component={AdminDashboard} />
              <AdminRoute path="/admin/courses" component={AdminCourses} />
              <AdminRoute path="/admin/courses/:courseId" component={AdminCourseEditor} />
              <AdminRoute path="/admin/acessos" component={AdminAcessos} />
              <AdminRoute path="/admin/students" component={AdminStudents} />
              <AdminRoute path="/admin/students/:enrollmentId" component={AdminStudentProgress} />
              <AdminRoute path="/admin/students/:enrollmentId/journal" component={AdminStudentJournal} />
              <AdminRoute path="/admin/students/:enrollmentId/journal/:date" component={AdminStudentJournalDay} />
              <AdminRoute path="/admin/students/:enrollmentId/analista-operador" component={AdminAnalystOperator} />
              <AdminRoute path="/admin/students/:enrollmentId/analista-operador/:date" component={AdminAnalystOperatorDay} />

              <TutorRoute path="/tutor/students" component={TutorDashboard} />
              <TutorRoute path="/tutor/students/:enrollmentId/journal" component={TutorStudentJournal} />
              <TutorRoute path="/tutor/students/:enrollmentId/journal/:date" component={TutorStudentJournalDay} />
              <TutorRoute path="/tutor/students/:enrollmentId/analista-operador" component={TutorAnalystOperator} />
              <TutorRoute path="/tutor/students/:enrollmentId/analista-operador/:date" component={TutorAnalystOperatorDay} />
              
              <Route component={NotFound} />
            </Switch>
          </AppLayout>
        )}
      </Route>
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <UnauthorizedHandler />
          <AuthGate />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
