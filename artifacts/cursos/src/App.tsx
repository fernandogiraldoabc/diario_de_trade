import { AppLayout } from "@/components/layout/Shell";
import { Route, Switch, Router as WouterRouter } from "wouter";
import { ProtectedRoute } from "@/components/layout/ProtectedRoute";
import { AdminRoute } from "@/components/layout/AdminRoute";
import { TutorRoute } from "@/components/layout/TutorRoute";
import { PaManagerRoute } from "@/components/layout/PaManagerRoute";
import BibliotecaPA from "@/pages/BibliotecaPA";
import GerenciarPA from "@/pages/GerenciarPA";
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
import AdminAnalystOperator from "@/pages/admin/AdminAnalystOperator";
import AdminAnalystOperatorDay from "@/pages/admin/AdminAnalystOperatorDay";
import TutorAnalystOperator from "@/pages/tutor/TutorAnalystOperator";
import TutorAnalystOperatorDay from "@/pages/tutor/TutorAnalystOperatorDay";
import WinfutChart from "@/pages/WinfutChart";
import RecuperarSenha from "@/pages/RecuperarSenha";
import RedefinirSenha from "@/pages/RedefinirSenha";
import NotFound from "@/pages/not-found";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { setUnauthorizedHandler } from "@workspace/api-client-react";
import { useEffect } from "react";
import { useLocation } from "wouter";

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

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/recuperar-senha" component={RecuperarSenha} />
      <Route path="/redefinir-senha" component={RedefinirSenha} />
      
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
              <ProtectedRoute path="/grafico-winfut" component={WinfutChart} />
              <ProtectedRoute path="/biblioteca-pa" component={BibliotecaPA} />
              <PaManagerRoute path="/gerenciar-pa" component={GerenciarPA} />

              <AdminRoute path="/admin" component={AdminDashboard} />
              <AdminRoute path="/admin/courses" component={AdminCourses} />
              <AdminRoute path="/admin/courses/:courseId" component={AdminCourseEditor} />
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
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
