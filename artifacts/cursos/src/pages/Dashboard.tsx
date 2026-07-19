import { useListEnrollments, useListCourses } from "@workspace/api-client-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { BookOpen, Clock, Compass, PlayCircle } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

export default function Dashboard() {
  const { data: enrollments, isLoading: enrollmentsLoading } = useListEnrollments();
  const { data: courses, isLoading: coursesLoading } = useListCourses();

  const activeEnrollments = enrollments?.filter(e => e.progressPercent < 100) || [];
  const completedEnrollments = enrollments?.filter(e => e.progressPercent === 100) || [];
  
  const enrolledCourseIds = new Set(enrollments?.map(e => e.courseId) || []);
  const availableCourses = courses?.filter(c => !enrolledCourseIds.has(c.id) && c.published) || [];

  if (enrollmentsLoading || coursesLoading) {
    return (
      <div className="p-8 max-w-6xl mx-auto space-y-8">
        <Skeleton className="h-10 w-64" />
        <div className="grid md:grid-cols-2 gap-6">
          <Skeleton className="h-64 rounded-xl" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="p-8 md:p-12 max-w-6xl mx-auto space-y-12">
      <header>
        <h1 className="text-4xl font-serif font-bold text-foreground">Minha Área</h1>
        <p className="text-muted-foreground mt-2 text-lg">Continue de onde parou.</p>
      </header>

      {activeEnrollments.length > 0 && (
        <section className="space-y-6">
          <h2 className="text-2xl font-serif font-semibold border-b border-border/50 pb-2">Cursos em andamento</h2>
          <div className="grid md:grid-cols-2 gap-6">
            {activeEnrollments.map(enrollment => (
              <Card key={enrollment.id} className="overflow-hidden hover-elevate transition-all border-border/60">
                <div className="h-32 bg-secondary/50 relative">
                  {enrollment.course?.thumbnailUrl ? (
                    <img src={enrollment.course.thumbnailUrl} alt={enrollment.course.title} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                      <BookOpen className="h-10 w-10 opacity-20" />
                    </div>
                  )}
                  <div className="absolute top-4 right-4 bg-background/90 backdrop-blur text-xs font-medium px-2 py-1 rounded-md shadow-sm">
                    {enrollment.completedMaterials} / {enrollment.totalMaterials} etapas
                  </div>
                </div>
                <CardHeader className="pb-3">
                  <CardTitle className="font-serif text-xl">{enrollment.course?.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex justify-between text-sm text-muted-foreground mb-2">
                    <span>Progresso</span>
                    <span className="font-medium text-foreground">{Math.round(enrollment.progressPercent)}%</span>
                  </div>
                  <Progress value={enrollment.progressPercent} className="h-2 bg-secondary" />
                </CardContent>
                <CardFooter>
                  <Button asChild className="w-full">
                    <Link href={`/learn/${enrollment.id}`}>
                      <PlayCircle className="mr-2 h-4 w-4" /> Continuar
                    </Link>
                  </Button>
                </CardFooter>
              </Card>
            ))}
          </div>
        </section>
      )}

      {activeEnrollments.length === 0 && enrollments?.length === 0 && (
        <div className="py-16 text-center border-2 border-dashed border-border/50 rounded-2xl bg-secondary/20">
          <Compass className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-2xl font-serif font-medium mb-2">Sua área está vazia</h3>
          <p className="text-muted-foreground max-w-md mx-auto mb-6">
            Você ainda não está matriculado em nenhum curso. Explore o catálogo para encontrar algo do seu interesse.
          </p>
          <Button asChild size="lg">
            <Link href="/courses">Explorar cursos</Link>
          </Button>
        </div>
      )}

      {availableCourses.length > 0 && (
        <section className="space-y-6 pt-8">
          <div className="flex items-center justify-between border-b border-border/50 pb-2">
            <h2 className="text-2xl font-serif font-semibold">Descobrir</h2>
            <Button variant="ghost" asChild>
              <Link href="/courses">Ver todos</Link>
            </Button>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {availableCourses.slice(0, 3).map(course => (
              <Card key={course.id} className="group hover-elevate border-border/60 bg-card">
                <CardHeader>
                  <CardTitle className="font-serif leading-tight">{course.title}</CardTitle>
                  <CardDescription className="line-clamp-2 mt-2 text-sm">{course.description}</CardDescription>
                </CardHeader>
                <CardFooter>
                  <Button variant="secondary" asChild className="w-full">
                    <Link href={`/courses/${course.id}`}>Ver detalhes</Link>
                  </Button>
                </CardFooter>
              </Card>
            ))}
          </div>
        </section>
      )}

      {completedEnrollments.length > 0 && (
        <section className="space-y-6 pt-8">
          <h2 className="text-2xl font-serif font-semibold border-b border-border/50 pb-2">Concluídos</h2>
          <div className="grid md:grid-cols-3 gap-4">
            {completedEnrollments.map(enrollment => (
              <Link key={enrollment.id} href={`/learn/${enrollment.id}`}>
                <Card className="hover:bg-secondary/20 transition-colors cursor-pointer border-border/60">
                  <CardHeader className="py-4">
                    <div className="flex items-start justify-between">
                      <CardTitle className="text-lg font-serif">{enrollment.course?.title}</CardTitle>
                      <div className="h-6 w-6 rounded-full bg-green-100 text-green-700 flex items-center justify-center">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                      </div>
                    </div>
                  </CardHeader>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
