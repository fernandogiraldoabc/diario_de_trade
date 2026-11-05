import { useListAllEnrollments } from "@workspace/api-client-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Search, Users, BarChart2 } from "lucide-react";
import { useState } from "react";
import { useLocation } from "wouter";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { Link } from "wouter";

function useSetUserRole() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: "student" | "tutor" }) => {
      const res = await fetch(`/api/admin/users/${userId}/role`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ role }),
      });
      if (!res.ok) throw new Error("Falha ao alterar papel");
      return res.json();
    },
    onSuccess: (_, { role }) => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/enrollments"] });
      toast({ description: role === "tutor" ? "Usuário definido como tutor." : "Papel revertido para aluno." });
    },
    onError: () => {
      toast({ variant: "destructive", description: "Não foi possível alterar o papel do usuário." });
    },
  });
}

export default function AdminStudents() {
  const { data: enrollments, isLoading } = useListAllEnrollments();
  const [search, setSearch] = useState("");
  const [, setLocation] = useLocation();
  const setRole = useSetUserRole();

  const filtered = enrollments?.filter(e => {
    const term = search.toLowerCase();
    const name = (e.studentName || "").toLowerCase();
    const email = (e.studentEmail || "").toLowerCase();
    const course = (e.courseTitle || "").toLowerCase();
    return name.includes(term) || email.includes(term) || course.includes(term);
  });

  if (isLoading) {
    return (
      <div className="p-8 space-y-8">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-[400px] w-full rounded-xl" />
      </div>
    );
  }

  return (
    <div className="p-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border/50 pb-6">
        <div>
          <h1 className="text-3xl font-serif font-bold tracking-tight">Alunos</h1>
          <p className="text-muted-foreground mt-1">Acompanhe o progresso dos alunos em todos os cursos.</p>
          <Link href="/admin/acessos" className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline" data-testid="link-password-access">
            Gerenciar acessos e senhas
          </Link>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar alunos ou cursos…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 bg-background"
          />
        </div>
      </div>

      <div className="border border-border/60 rounded-xl overflow-hidden bg-card shadow-sm">
        <Table>
          <TableHeader className="bg-secondary/30">
            <TableRow>
              <TableHead>Aluno</TableHead>
              <TableHead>Curso</TableHead>
              <TableHead>Matrícula</TableHead>
              <TableHead className="w-[200px]">Progresso</TableHead>
              <TableHead className="w-[120px]">Papel</TableHead>
              <TableHead className="w-[60px]"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered?.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-40 text-center">
                  <Users className="h-8 w-8 text-muted-foreground mx-auto mb-2 opacity-50" />
                  <p className="text-muted-foreground">Nenhum aluno encontrado.</p>
                </TableCell>
              </TableRow>
            ) : (
              filtered?.map(env => {
                const studentRole = env.studentRole ?? "student";
                const isTutor = studentRole === "tutor";
                return (
                  <TableRow
                    key={env.id}
                    className="hover:bg-secondary/30 cursor-pointer"
                    onClick={() => setLocation(`/admin/students/${env.id}`)}
                  >
                    <TableCell>
                      <div className="font-medium text-foreground">{env.studentName || "Aluno sem nome"}</div>
                      <div className="text-xs text-muted-foreground">{env.studentEmail}</div>
                    </TableCell>
                    <TableCell className="font-medium text-primary">{env.courseTitle}</TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {format(new Date(env.enrolledAt), "dd/MM/yyyy", { locale: ptBR })}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Progress value={env.progressPercent} className="h-2 flex-1" />
                        <span className="text-xs font-medium w-9 text-right text-muted-foreground">
                          {Math.round(env.progressPercent)}%
                        </span>
                      </div>
                    </TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      {isTutor ? (
                        <Badge className="bg-violet-100 text-violet-700 border-violet-200 text-xs cursor-default">
                          Tutor
                        </Badge>
                      ) : null}
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-xs h-7 px-2 ml-1 text-muted-foreground hover:text-foreground"
                        disabled={setRole.isPending}
                        onClick={() =>
                          setRole.mutate({
                            userId: env.studentId!,
                            role: isTutor ? "student" : "tutor",
                          })
                        }
                      >
                        {isTutor ? "Remover tutor" : "Tornar tutor"}
                      </Button>
                    </TableCell>
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-primary"
                        onClick={(e) => { e.stopPropagation(); setLocation(`/admin/students/${env.id}`); }}
                      >
                        <BarChart2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
