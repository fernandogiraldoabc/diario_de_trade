import { useGetCourse, useListEnrollments, useEnrollInCourse, getListEnrollmentsQueryKey } from "@workspace/api-client-react";
import { Link, useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { BookOpen, ArrowLeft, Layers, FileText, CheckCircle2 } from "lucide-react";

export default function CourseDetail({ params }: { params: { courseId: string } }) {
  const courseId = parseInt(params.courseId);
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();

  const { data: course, isLoading: courseLoading } = useGetCourse(courseId, { 
    query: { enabled: !!courseId } 
  });
  
  const { data: enrollments, isLoading: enrollmentsLoading } = useListEnrollments();
  
  const enrollMutation = useEnrollInCourse({
    mutation: {
      onSuccess: (newEnrollment) => {
        queryClient.invalidateQueries({ queryKey: getListEnrollmentsQueryKey() });
        setLocation(`/learn/${newEnrollment.id}`);
      }
    }
  });

  if (courseLoading || enrollmentsLoading) {
    return (
      <div className="p-8 max-w-4xl mx-auto space-y-8">
        <Skeleton className="h-6 w-24 mb-8" />
        <Skeleton className="h-12 w-3/4" />
        <Skeleton className="h-32 w-full" />
        <div className="grid gap-4 mt-12">
          {[1, 2, 3].map(i => <Skeleton key={i} className="h-16" />)}
        </div>
      </div>
    );
  }

  if (!course) {
    return (
      <div className="p-12 text-center">
        <h2 className="text-2xl font-serif">Curso não encontrado</h2>
        <Button asChild variant="link" className="mt-4"><Link href="/courses">Voltar ao catálogo</Link></Button>
      </div>
    );
  }

  const enrollment = enrollments?.find(e => e.courseId === course.id);
  const isEnrolled = !!enrollment;

  return (
    <div className="min-h-screen bg-background pb-20">
      <div className="bg-secondary/30 border-b border-border/50 pt-8 pb-16">
        <div className="max-w-4xl mx-auto px-6 md:px-8">
          <Button asChild variant="ghost" size="sm" className="mb-8 -ml-3 text-muted-foreground hover:text-foreground">
            <Link href="/courses"><ArrowLeft className="mr-2 h-4 w-4" /> Voltar ao catálogo</Link>
          </Button>
          
          <div className="grid md:grid-cols-[1fr_300px] gap-10 items-start">
            <div>
              <h1 className="text-4xl md:text-5xl font-serif font-bold text-foreground leading-tight mb-6">
                {course.title}
              </h1>
              <p className="text-lg text-muted-foreground whitespace-pre-wrap leading-relaxed">
                {course.description}
              </p>
            </div>
            
            <div className="bg-card border border-border/60 rounded-xl shadow-sm p-6 sticky top-24">
              {course.thumbnailUrl ? (
                <img src={course.thumbnailUrl} alt="" className="w-full h-40 object-cover rounded-lg mb-6" />
              ) : (
                <div className="w-full h-40 bg-secondary/50 rounded-lg flex items-center justify-center mb-6">
                  <BookOpen className="h-10 w-10 text-muted-foreground opacity-30" />
                </div>
              )}
              
              <div className="space-y-4 mb-6">
                <div className="flex items-center text-sm">
                  <Layers className="h-4 w-4 text-primary mr-3" />
                  <span className="font-medium text-foreground">{course.modules.length} Módulos</span>
                </div>
                <div className="flex items-center text-sm">
                  <FileText className="h-4 w-4 text-primary mr-3" />
                  <span className="font-medium text-foreground">
                    {course.modules.reduce((acc, m) => acc + m.materials.length, 0)} Materiais
                  </span>
                </div>
              </div>

              {isEnrolled ? (
                <div className="space-y-3">
                  <div className="bg-secondary/50 text-secondary-foreground text-sm font-medium py-2 px-3 rounded-md text-center flex items-center justify-center">
                    <CheckCircle2 className="h-4 w-4 mr-2 text-primary" /> Matriculado
                  </div>
                  <Button asChild className="w-full hover-elevate">
                    <Link href={`/learn/${enrollment.id}`}>Continuar aprendendo</Link>
                  </Button>
                </div>
              ) : (
                <Button 
                  className="w-full hover-elevate" 
                  size="lg"
                  onClick={() => enrollMutation.mutate({ data: { courseId: course.id } })}
                  disabled={enrollMutation.isPending}
                >
                  {enrollMutation.isPending ? "Matriculando…" : "Matricular-se"}
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-6 md:px-8 mt-16">
        <h2 className="text-2xl font-serif font-semibold mb-8">Ementa do curso</h2>
        
        <div className="space-y-6">
          {course.modules.length === 0 ? (
            <p className="text-muted-foreground italic">A ementa está sendo preparada.</p>
          ) : (
            course.modules.map((module, idx) => (
              <div key={module.id} className="border border-border/60 rounded-xl overflow-hidden bg-card">
                <div className="p-5 bg-secondary/10 border-b border-border/40">
                  <div className="text-sm font-medium text-primary mb-1">Módulo {idx + 1}</div>
                  <h3 className="text-lg font-serif font-medium">{module.title}</h3>
                  {module.description && (
                    <p className="text-muted-foreground text-sm mt-2">{module.description}</p>
                  )}
                </div>
                <div className="divide-y divide-border/30">
                  {module.materials.length === 0 ? (
                    <div className="p-4 text-sm text-muted-foreground italic">Nenhum material adicionado ainda.</div>
                  ) : (
                    module.materials.map((material, mIdx) => (
                      <div key={material.id} className="p-4 flex items-start gap-4">
                        <div className="flex-shrink-0 mt-0.5 text-muted-foreground text-xs font-mono bg-secondary px-2 py-0.5 rounded">
                          {idx + 1}.{mIdx + 1}
                        </div>
                        <div className="flex-1">
                          <h4 className="font-medium text-foreground text-sm">{material.title}</h4>
                          <span className="text-xs text-muted-foreground uppercase tracking-wider mt-1 block">
                            {material.type}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
