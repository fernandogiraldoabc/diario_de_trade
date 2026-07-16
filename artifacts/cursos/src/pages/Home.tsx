import { useAuth } from "@workspace/replit-auth-web";
import { useUserRole } from "@/hooks/use-user-role";
import { Redirect } from "wouter";
import { Button } from "@/components/ui/button";
import { BookOpen, GraduationCap } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

export default function Home() {
  const { isAuthenticated, isLoading, login } = useAuth();
  const { data: role, isLoading: roleLoading } = useUserRole();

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
          Sign In
        </Button>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center text-center px-6 -mt-20">
        <div className="max-w-3xl space-y-8">
          <div className="inline-flex items-center rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-sm text-primary font-medium mb-4">
            <BookOpen className="mr-2 h-4 w-4" />
            Your Personal Study Room
          </div>
          <h1 className="text-5xl md:text-7xl font-serif text-foreground leading-[1.1] tracking-tight">
            Learn at your own pace. <br />
            <span className="text-primary italic">Grow every day.</span>
          </h1>
          <p className="text-xl text-muted-foreground max-w-xl mx-auto leading-relaxed">
            Welcome to Cursos. A focused, quiet place to access your course materials,
            track your progress, and master new skills without the noise.
          </p>
          <div className="pt-8">
            <Button size="lg" onClick={login} className="h-14 px-8 text-lg rounded-full shadow-sm hover-elevate">
              Get Started
            </Button>
          </div>
        </div>
      </main>
      
      <div className="fixed bottom-0 left-0 w-full h-1/3 bg-gradient-to-t from-secondary/50 to-transparent pointer-events-none -z-10" />
    </div>
  );
}
