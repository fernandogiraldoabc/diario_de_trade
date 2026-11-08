import { useListCourses, useListEnrollments } from "@workspace/api-client-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { BookOpen, Users, Layout } from "lucide-react";

export default function Catalog() {
  const { data: courses, isLoading: coursesLoading } = useListCourses();
  const { data: enrollments } = useListEnrollments();

  const enrolledCourseIds = new Set(enrollments?.map(e => e.courseId) || []);
  const publishedCourses = courses?.filter(c => c.published) || [];

  if (coursesLoading) {
    return (
      <div className="p-8 max-w-6xl mx-auto space-y-8">
        <Skeleton className="h-12 w-48 mb-8" />
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map(i => (
            <Skeleton key={i} className="h-80 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="p-8 md:p-12 max-w-6xl mx-auto space-y-10">
      <header className="max-w-2xl">
        <h1 className="text-4xl md:text-5xl font-serif font-bold text-foreground">Catálogo de Cursos</h1>
        <p className="text-muted-foreground mt-4 text-lg leading-relaxed">
          Explore nossa coleção de cursos elaborados com cuidado. Escolha um tema e comece sua jornada hoje.
        </p>
      </header>

      {publishedCourses.length === 0 ? (
        <div className="py-20 text-center border-2 border-dashed border-border/50 rounded-2xl bg-secondary/10">
          <BookOpen className="h-12 w-12 text-muted-foreground mx-auto mb-4 opacity-50" />
          <h3 className="text-xl font-serif font-medium text-muted-foreground">Nenhum curso disponível ainda</h3>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {publishedCourses.map(course => {
            const isEnrolled = enrolledCourseIds.has(course.id);
            const enrollment = enrollments?.find(e => e.courseId === course.id);

            return (
              <Card key={course.id} className="flex flex-col overflow-hidden hover-elevate transition-all border-border/60">
                <div className="h-40 bg-secondary/30 relative">
                  {course.thumbnailUrl ? (
                    <img src={course.thumbnailUrl} alt={course.title} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                      <BookOpen className="h-10 w-10 opacity-20" />
                    </div>
                  )}
                  {isEnrolled && (
                    <div className="absolute top-4 right-4">
                      <Badge className="bg-primary text-primary-foreground shadow-sm">
                        Matriculado
                      </Badge>
                    </div>
                  )}
                </div>
                
                <CardHeader className="flex-1">
                  <CardTitle className="font-serif text-xl leading-tight line-clamp-2 mb-2">
                    {course.title}
                  </CardTitle>
                  <CardDescription className="line-clamp-3">
                    {course.description}
                  </CardDescription>
                </CardHeader>
                
                <CardContent className="py-0">
                  <div className="flex items-center gap-4 text-xs text-muted-foreground mb-4">
                    <div className="flex items-center gap-1">
                      <Layout className="h-3.5 w-3.5" />
                      <span>{course.moduleCount || 0} módulos</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" />
                      <span>{course.enrollmentCount || 0} alunos</span>
                    </div>
                  </div>
                </CardContent>
                
                <CardFooter className="pt-4 border-t border-border/30 bg-secondary/10 mt-auto">
                  {isEnrolled ? (
                    <div className="w-full flex items-center justify-between">
                      <span className="text-sm font-medium text-muted-foreground">
                        {Math.round(enrollment?.progressPercent || 0)}% concluído
                      </span>
                      <Button asChild variant="secondary" size="sm">
                        <Link href={`/learn/${enrollment?.id}`}>Continuar</Link>
                      </Button>
                    </div>
                  ) : (
                    <Button asChild className="w-full">
                      <Link href={`/courses/${course.id}`}>Ver detalhes</Link>
                    </Button>
                  )}
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
