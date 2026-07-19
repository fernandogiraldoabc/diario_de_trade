import { useState } from "react";
import { 
  useGetEnrollmentProgress, 
  useMarkMaterialComplete, 
  useUnmarkMaterialComplete,
  useSubmitFormResponse,
  useUpdateChecklistResponse,
  getGetEnrollmentProgressQueryKey
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { ArrowLeft, CheckCircle2, Circle, FileText, CheckSquare, AlignLeft, Menu, ArrowRight, Lock } from "lucide-react";
import { MaterialViewer } from "@/components/learn/MaterialViewer";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";

export default function Learn() {
  const [location, setLocation] = useLocation();
  const enrollmentIdMatch = location.match(/\/learn\/(\d+)/);
  const enrollmentId = enrollmentIdMatch ? parseInt(enrollmentIdMatch[1]) : 0;
  
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeMaterialId, setActiveMaterialId] = useState<number | null>(null);

  const queryClient = useQueryClient();

  const { data: progress, isLoading } = useGetEnrollmentProgress(enrollmentId, {
    query: { enabled: !!enrollmentId }
  });

  const markComplete = useMarkMaterialComplete({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetEnrollmentProgressQueryKey(enrollmentId) });
      }
    }
  });

  const markIncomplete = useUnmarkMaterialComplete({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetEnrollmentProgressQueryKey(enrollmentId) });
      }
    }
  });

  if (isLoading || !progress) {
    return (
      <div className="flex h-screen bg-background">
        <div className="w-80 border-r border-border/50 hidden md:block p-6">
          <Skeleton className="h-8 w-3/4 mb-6" />
          <Skeleton className="h-4 w-full mb-10" />
          <div className="space-y-4">
            {[1, 2, 3].map(i => <Skeleton key={i} className="h-12 w-full" />)}
          </div>
        </div>
        <div className="flex-1 p-8">
          <Skeleton className="h-full w-full rounded-xl" />
        </div>
      </div>
    );
  }

  // Flatten materials to find first incomplete or first overall, and for prev/next navigation
  const allMaterials = progress.modules.flatMap(m => m.materials);
  
  // Set initial active material if none selected
  if (!activeMaterialId && allMaterials.length > 0) {
    const firstIncomplete = allMaterials.find(m => !progress.completedMaterialIds.includes(m.id));
    setActiveMaterialId(firstIncomplete ? firstIncomplete.id : allMaterials[0].id);
  }

  const activeMaterial = allMaterials.find(m => m.id === activeMaterialId);
  const activeMaterialIndex = allMaterials.findIndex(m => m.id === activeMaterialId);
  const activeModule = progress.modules.find(m => m.id === activeMaterial?.moduleId);
  
  const prevMaterial = activeMaterialIndex > 0 ? allMaterials[activeMaterialIndex - 1] : null;
  const nextMaterial = activeMaterialIndex < allMaterials.length - 1 ? allMaterials[activeMaterialIndex + 1] : null;

  const isCompleted = activeMaterial ? progress.completedMaterialIds.includes(activeMaterial.id) : false;

  const handleToggleComplete = () => {
    if (!activeMaterial) return;
    if (isCompleted) {
      markIncomplete.mutate({ materialId: activeMaterial.id });
    } else {
      markComplete.mutate({ data: { enrollmentId, materialId: activeMaterial.id } });
    }
  };

  const getIconForType = (type: string) => {
    switch (type) {
      case 'pdf': return <FileText className="h-4 w-4" />;
      case 'form': return <AlignLeft className="h-4 w-4" />;
      case 'checklist': return <CheckSquare className="h-4 w-4" />;
      default: return <FileText className="h-4 w-4" />;
    }
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-[#F9F8F4]">
      <div className="p-4 md:p-6 pb-4 border-b border-border/50 shrink-0">
        <Button asChild variant="ghost" size="sm" className="mb-4 -ml-2 text-muted-foreground h-8">
          <Link href="/dashboard"><ArrowLeft className="mr-2 h-3.5 w-3.5" /> Início</Link>
        </Button>
        <h2 className="font-serif font-bold text-lg mb-4 leading-tight">Progresso do curso</h2>
        <div className="flex items-center justify-between text-xs font-medium mb-2 text-muted-foreground">
          <span>{Math.round(progress.progressPercent)}% concluído</span>
          <span>{progress.completedMaterialIds.length} / {allMaterials.length}</span>
        </div>
        <Progress value={progress.progressPercent} className="h-1.5 bg-border" />
      </div>
      
      <ScrollArea className="flex-1">
        <div className="p-4 md:p-6 pt-2">
          {progress.modules.map((module, mIdx) => {
            const isAccessible = module.isAccessible !== false;
            return (
              <div key={module.id} className="mb-6 last:mb-0">
                <h3 className={cn(
                  "font-serif font-medium text-sm mb-3 sticky top-0 bg-[#F9F8F4] py-1 z-10 flex items-center gap-2",
                  isAccessible ? "text-muted-foreground" : "text-muted-foreground/50"
                )}>
                  {mIdx + 1}. {module.title}
                  {!isAccessible && <Lock className="h-3 w-3 shrink-0" />}
                </h3>
                <div className="space-y-1 pl-2 border-l border-border/60 ml-2">
                  {module.materials.map((material) => {
                    const isActive = material.id === activeMaterialId;
                    const isDone = progress.completedMaterialIds.includes(material.id);
                    
                    return (
                      <button
                        key={material.id}
                        disabled={!isAccessible}
                        onClick={() => {
                          if (!isAccessible) return;
                          setActiveMaterialId(material.id);
                          setSidebarOpen(false);
                        }}
                        className={cn(
                          "w-full text-left px-3 py-2 rounded-md text-sm transition-colors flex items-start gap-3 group relative -left-[17px]",
                          !isAccessible
                            ? "opacity-40 cursor-not-allowed"
                            : isActive
                              ? "bg-primary/10 text-primary font-medium"
                              : "hover:bg-secondary/50 text-foreground"
                        )}
                      >
                        <div className="mt-0.5 shrink-0 bg-[#F9F8F4] py-1">
                          {!isAccessible ? (
                            <Lock className="h-4 w-4 text-muted-foreground" />
                          ) : isDone ? (
                            <CheckCircle2 className="h-4 w-4 text-primary" />
                          ) : (
                            <Circle className={cn("h-4 w-4", isActive ? "text-primary" : "text-muted-foreground group-hover:text-foreground")} />
                          )}
                        </div>
                        <div className="flex-1 flex flex-col pt-0.5">
                          <span className="line-clamp-2 leading-snug">{material.title}</span>
                          <span className="text-[10px] uppercase tracking-wider text-muted-foreground mt-1 flex items-center gap-1">
                            {getIconForType(material.type)} {material.type}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </ScrollArea>
    </div>
  );

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      {/* Desktop Sidebar */}
      <div className="w-80 border-r border-border/50 hidden md:block shrink-0 h-full">
        <SidebarContent />
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col h-full min-w-0">
        {/* Mobile Header */}
        <header className="h-14 md:h-16 flex items-center px-4 md:px-8 border-b border-border/50 shrink-0 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 z-10 justify-between">
          <div className="flex items-center gap-4">
            <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="md:hidden -ml-2">
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="p-0 w-80 [&>button]:hidden border-r-0">
                <SidebarContent />
              </SheetContent>
            </Sheet>
            
            {activeModule && (
              <div className="hidden md:flex items-center text-sm font-medium text-muted-foreground">
                <span className="truncate max-w-[200px]">{activeModule.title}</span>
                <span className="mx-2 text-border">/</span>
                <span className="text-foreground truncate max-w-[300px]">{activeMaterial?.title}</span>
              </div>
            )}
          </div>
          
          {activeMaterial && (
            <Button
              variant={isCompleted ? "outline" : "default"}
              size="sm"
              onClick={handleToggleComplete}
              className={cn("shrink-0", isCompleted && "text-primary border-primary hover:bg-primary/5")}
              disabled={markComplete.isPending || markIncomplete.isPending}
            >
              {isCompleted ? (
                <><CheckCircle2 className="mr-2 h-4 w-4" /> Concluído</>
              ) : (
                "Marcar como concluído"
              )}
            </Button>
          )}
        </header>

        {/* Viewer Area */}
        <div className="flex-1 overflow-auto bg-[#F2F1EE]">
          <div className="max-w-4xl mx-auto p-4 md:p-8 h-full flex flex-col">
            {activeMaterial ? (
              <div className="bg-card border border-border/60 rounded-xl shadow-sm flex-1 overflow-hidden flex flex-col">
                <MaterialViewer 
                  material={activeMaterial} 
                  enrollmentId={enrollmentId} 
                  isCompleted={isCompleted}
                  onAutoMarkComplete={() => {
                    if (!isCompleted) markComplete.mutate({ data: { enrollmentId, materialId: activeMaterial.id } });
                  }}
                />
              </div>
            ) : (
              <div className="flex-1 flex items-center justify-center text-muted-foreground">
                Selecione um material na barra lateral para começar.
              </div>
            )}

            {/* Navigation Footer */}
            <div className="flex items-center justify-between mt-6 shrink-0">
              <Button
                variant="outline"
                onClick={() => prevMaterial && setActiveMaterialId(prevMaterial.id)}
                disabled={!prevMaterial}
                className="bg-card"
              >
                <ArrowLeft className="mr-2 h-4 w-4" /> Anterior
              </Button>
              <Button
                onClick={() => {
                  if (!isCompleted && activeMaterial) {
                    markComplete.mutate({ data: { enrollmentId, materialId: activeMaterial.id } });
                  }
                  if (nextMaterial) setActiveMaterialId(nextMaterial.id);
                }}
                disabled={!nextMaterial}
              >
                {isCompleted ? "Próximo Material" : "Concluir & Continuar"} <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
