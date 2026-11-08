import React, { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@workspace/replit-auth-web";
import { useUserRole } from "@/hooks/use-user-role";
import { EMAIL_PASSWORD_RECOVERY_VISIBLE } from "@/lib/password-reset-api";
import { BookOpen, Compass, GraduationCap, LayoutDashboard, LogOut, TrendingUp, Users, Scale, BarChart3, KeyRound, Library, FolderCog, ShieldCheck, CalendarDays, Activity } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";

export function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const { data: role } = useUserRole();
  const [location] = useLocation();

  const isAdmin = role === "admin";
  const isTutor = role === "tutor";

  const studentLinks = [
    { href: "/dashboard", label: "Início", icon: LayoutDashboard },
    { href: "/courses", label: "Descobrir", icon: Compass },
    { href: "/meu-caminho", label: "Meu Caminho", icon: TrendingUp },
    { href: "/analista-operador", label: "Analista x Operador", icon: Scale },
    { href: "/comparativo-semanal", label: "Comparativo semanal", icon: CalendarDays },
    { href: "/grafico-winfut", label: "Gráfico WINFUT", icon: BarChart3 },
  ];

  const adminLinks = [
    { href: "/admin", label: "Visão Geral", icon: LayoutDashboard },
    { href: "/admin/courses", label: "Gerenciar Cursos", icon: BookOpen },
    { href: "/admin/students", label: "Alunos", icon: Users },
    { href: "/admin/acessos", label: "Acessos e senhas", icon: ShieldCheck },
    { href: "/comparativo-semanal", label: "Comparativo semanal", icon: CalendarDays },
  ];

  const tutorLinks = [
    { href: "/tutor/students", label: "Alunos", icon: Users },
    { href: "/comparativo-semanal", label: "Comparativo semanal", icon: CalendarDays },
  ];

  const links = [
    ...(isAdmin ? adminLinks : isTutor ? tutorLinks : studentLinks),
    { href: "/tempo-real", label: "Tempo real", icon: Activity },
    { href: "/biblioteca-pa", label: "Biblioteca PA", icon: Library },
    ...(isAdmin || isTutor ? [{ href: "/gerenciar-pa", label: "Gerenciar PA", icon: FolderCog }] : []),
    ...(EMAIL_PASSWORD_RECOVERY_VISIBLE ? [{ href: "/recuperar-senha", label: "Redefinir senha", icon: KeyRound }] : []),
  ];

  const roleLabel = isAdmin ? "Administrador" : isTutor ? "Tutor" : "Aluno";
  const homeHref = isAdmin ? "/admin" : isTutor ? "/tutor/students" : "/dashboard";

  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full bg-background text-foreground">
        <Sidebar className="border-r border-border/50 bg-card">
          <SidebarHeader className="p-4 border-b border-border/50">
            <Link href={homeHref} className="flex items-center gap-2 px-2 hover:opacity-80 transition-opacity">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
                <GraduationCap className="h-5 w-5" />
              </div>
              <span className="font-serif font-semibold text-lg">Cursos</span>
            </Link>
          </SidebarHeader>

          <SidebarContent className="p-2 gap-1">
            <SidebarMenu>
              {links.map((link) => (
                <SidebarMenuItem key={link.href}>
                  <SidebarMenuButton
                    asChild
                    isActive={location === link.href || location.startsWith(link.href + "/")}
                    className={cn(
                      "font-medium",
                      (location === link.href || location.startsWith(link.href + "/")) && "bg-secondary text-secondary-foreground"
                    )}
                  >
                    <Link href={link.href} className="flex items-center gap-3">
                      <link.icon className="h-4 w-4" />
                      <span>{link.label}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarContent>

          <SidebarFooter className="p-4 border-t border-border/50">
            <div className="flex items-center gap-3 mb-4 px-2">
              <Avatar className="h-9 w-9 border border-border/50">
                <AvatarImage src={user?.profileImageUrl || undefined} />
                <AvatarFallback className="bg-primary/10 text-primary">{user?.firstName?.charAt(0) || "U"}</AvatarFallback>
              </Avatar>
              <div className="flex flex-col overflow-hidden">
                <span className="text-sm font-medium truncate">{user?.firstName} {user?.lastName}</span>
                <span className="text-xs text-muted-foreground truncate">{roleLabel}</span>
              </div>
            </div>
            <Button variant="ghost" className="w-full justify-start text-muted-foreground hover:text-foreground" onClick={logout}>
              <LogOut className="mr-2 h-4 w-4" />
              Sair
            </Button>
          </SidebarFooter>
        </Sidebar>

        <main className="flex-1 flex flex-col min-w-0">
          <header className="h-14 flex items-center px-4 border-b border-border/50 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 sticky top-0 z-10 lg:hidden">
            <SidebarTrigger />
            <div className="ml-auto font-serif font-semibold">Cursos</div>
          </header>
          <div className="flex-1 overflow-auto">
            {children}
          </div>
        </main>
      </div>
    </SidebarProvider>
  );
}
