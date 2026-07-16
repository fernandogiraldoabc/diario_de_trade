import { useState, useRef, useEffect } from "react";
import { 
  useGetCourse, 
  useUpdateCourse, 
  useCreateModule, 
  useUpdateModule, 
  useDeleteModule,
  useCreateMaterial,
  useUpdateMaterial,
  useDeleteMaterial,
  useRequestUploadUrl,
  getGetCourseQueryKey
} from "@workspace/api-client-react";
import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Save, Plus, GripVertical, FileText, AlignLeft, CheckSquare, Trash2, Edit2, UploadCloud, Loader2 } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export default function AdminCourseEditor({ params }: { params: { courseId: string } }) {
  const courseId = parseInt(params.courseId);
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: course, isLoading } = useGetCourse(courseId, { 
    query: { enabled: !!courseId } 
  });

  const updateCourse = useUpdateCourse({
    mutation: {
      onSuccess: () => {
        toast({ description: "Course updated successfully" });
        queryClient.invalidateQueries({ queryKey: getGetCourseQueryKey(courseId) });
      }
    }
  });

  const createModule = useCreateModule({
    mutation: {
      onSuccess: () => {
        setNewModuleOpen(false);
        setNewModuleTitle("");
        toast({ description: "Module added" });
        queryClient.invalidateQueries({ queryKey: getGetCourseQueryKey(courseId) });
      }
    }
  });

  const deleteModule = useDeleteModule({
    mutation: {
      onSuccess: () => {
        toast({ description: "Module deleted" });
        queryClient.invalidateQueries({ queryKey: getGetCourseQueryKey(courseId) });
      }
    }
  });

  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [newModuleOpen, setNewModuleOpen] = useState(false);
  const [newModuleTitle, setNewModuleTitle] = useState("");

  useEffect(() => {
    if (course) {
      setTitle(course.title);
      setDesc(course.description);
    }
  }, [course]);

  if (isLoading) return <div className="p-8"><Skeleton className="h-[600px] w-full rounded-xl" /></div>;
  if (!course) return <div className="p-8 text-center text-muted-foreground">Course not found</div>;

  const handleSaveCourse = () => {
    updateCourse.mutate({ courseId, data: { title, description: desc } });
  };

  const handleAddModule = (e: React.FormEvent) => {
    e.preventDefault();
    createModule.mutate({ courseId, data: { title: newModuleTitle, order: course.modules.length } });
  };

  return (
    <div className="p-8 max-w-5xl mx-auto space-y-10">
      <div className="flex items-center justify-between border-b border-border/50 pb-6">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => setLocation("/admin/courses")} className="-ml-2">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-3xl font-serif font-bold tracking-tight">Edit Course</h1>
            <p className="text-muted-foreground mt-1">Configure details and manage syllabus.</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 mr-4 bg-secondary/30 px-3 py-1.5 rounded-md">
            <Switch 
              checked={course.published} 
              onCheckedChange={(c) => updateCourse.mutate({ courseId, data: { published: c } })}
              disabled={updateCourse.isPending}
            />
            <span className="text-sm font-medium">{course.published ? "Published" : "Draft"}</span>
          </div>
          <Button onClick={handleSaveCourse} disabled={updateCourse.isPending} className="hover-elevate">
            <Save className="mr-2 h-4 w-4" /> Save Details
          </Button>
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-8">
        <div className="md:col-span-1 space-y-6">
          <div className="bg-card border border-border/60 rounded-xl p-6 shadow-sm space-y-4 sticky top-6">
            <h2 className="font-serif text-lg font-semibold border-b border-border/40 pb-2">Basic Info</h2>
            <div className="space-y-2">
              <Label>Title</Label>
              <Input value={title} onChange={e => setTitle(e.target.value)} className="bg-background" />
            </div>
            <div className="space-y-2">
              <Label>Description</Label>
              <Textarea value={desc} onChange={e => setDesc(e.target.value)} rows={6} className="bg-background resize-none" />
            </div>
          </div>
        </div>

        <div className="md:col-span-2 space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-2xl font-semibold">Syllabus</h2>
            <Dialog open={newModuleOpen} onOpenChange={setNewModuleOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" size="sm" className="bg-background"><Plus className="mr-2 h-4 w-4" /> Add Module</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>New Module</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleAddModule} className="space-y-4 pt-4">
                  <div className="space-y-2">
                    <Label>Module Title</Label>
                    <Input value={newModuleTitle} onChange={e => setNewModuleTitle(e.target.value)} required placeholder="e.g. Chapter 1: Basics" />
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="ghost" onClick={() => setNewModuleOpen(false)}>Cancel</Button>
                    <Button type="submit" disabled={createModule.isPending}>Add Module</Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </div>

          {course.modules.length === 0 ? (
            <div className="py-12 text-center border-2 border-dashed border-border/50 rounded-xl bg-secondary/10">
              <p className="text-muted-foreground">No modules yet. Create one to start building your course.</p>
            </div>
          ) : (
            <Accordion type="multiple" defaultValue={course.modules.map(m => m.id.toString())} className="space-y-4">
              {course.modules.map((module, mIdx) => (
                <AccordionItem key={module.id} value={module.id.toString()} className="border border-border/60 rounded-xl bg-card overflow-hidden shadow-sm">
                  <AccordionTrigger className="px-5 py-4 hover:no-underline hover:bg-secondary/20 transition-colors">
                    <div className="flex items-center gap-3 text-left">
                      <div className="text-sm font-medium text-primary bg-primary/10 px-2 py-0.5 rounded">Mod {mIdx + 1}</div>
                      <span className="font-serif text-lg">{module.title}</span>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="px-5 pb-5 pt-2">
                    <div className="space-y-4">
                      {module.materials.length === 0 ? (
                        <p className="text-sm text-muted-foreground italic pl-2">No materials in this module.</p>
                      ) : (
                        <div className="space-y-2">
                          {module.materials.map((mat, idx) => (
                            <MaterialRow key={mat.id} material={mat} index={idx} courseId={courseId} />
                          ))}
                        </div>
                      )}
                      
                      <div className="pt-4 flex items-center justify-between border-t border-border/40 mt-4">
                        <AddMaterialDialog moduleId={module.id} courseId={courseId} nextOrder={module.materials.length} />
                        <Button 
                          variant="ghost" 
                          size="sm" 
                          className="text-destructive hover:text-destructive hover:bg-destructive/10"
                          onClick={() => {
                            if (confirm("Delete this module and all its materials?")) {
                              deleteModule.mutate({ moduleId: module.id });
                            }
                          }}
                        >
                          <Trash2 className="h-4 w-4 mr-2" /> Delete Module
                        </Button>
                      </div>
                    </div>
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          )}
        </div>
      </div>
    </div>
  );
}

function MaterialRow({ material, index, courseId }: { material: any, index: number, courseId: number }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  const deleteMat = useDeleteMaterial({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetCourseQueryKey(courseId) });
        toast({ description: "Material removed" });
      }
    }
  });

  const getIcon = () => {
    if (material.type === 'pdf') return <FileText className="h-4 w-4" />;
    if (material.type === 'form') return <AlignLeft className="h-4 w-4" />;
    return <CheckSquare className="h-4 w-4" />;
  };

  return (
    <div className="flex items-center gap-3 p-3 bg-background border border-border/50 rounded-lg group hover:border-primary/30 transition-colors">
      <GripVertical className="h-4 w-4 text-muted-foreground opacity-30 cursor-grab" />
      <div className="flex items-center justify-center w-8 h-8 rounded bg-secondary/50 text-muted-foreground shrink-0">
        {getIcon()}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-foreground truncate">{material.title}</p>
        <p className="text-[10px] uppercase tracking-wider text-muted-foreground mt-0.5">{material.type}</p>
      </div>
      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => deleteMat.mutate({ materialId: material.id })}>
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

function AddMaterialDialog({ moduleId, courseId, nextOrder }: { moduleId: number, courseId: number, nextOrder: number }) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<"pdf"|"form"|"checklist">("pdf");
  const [title, setTitle] = useState("");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const requestUrl = useRequestUploadUrl();
  
  const createMat = useCreateMaterial({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetCourseQueryKey(courseId) });
        toast({ description: "Material created" });
        setOpen(false);
        reset();
      }
    }
  });

  const reset = () => {
    setTitle("");
    setType("pdf");
    setFile(null);
    setIsUploading(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title) return;

    if (type === "pdf") {
      if (!file) {
        toast({ variant: "destructive", description: "Please select a PDF file" });
        return;
      }
      
      setIsUploading(true);
      try {
        const { uploadURL, objectPath } = await requestUrl.mutateAsync({ 
          data: { name: file.name, size: file.size, contentType: file.type } 
        });

        const uploadRes = await fetch(uploadURL, {
          method: "PUT",
          headers: { "Content-Type": file.type },
          body: file
        });

        if (!uploadRes.ok) throw new Error("Upload failed");

        createMat.mutate({ 
          moduleId, 
          data: { title, type: "pdf", order: nextOrder, fileUrl: objectPath } 
        });
      } catch (err) {
        setIsUploading(false);
        toast({ variant: "destructive", description: "Failed to upload file" });
      }
    } else if (type === "checklist") {
      // Default empty checklist
      createMat.mutate({
        moduleId,
        data: { title, type, order: nextOrder, content: { items: [{id: '1', text: 'New item'}] } }
      });
    } else {
      // Default empty form
      createMat.mutate({
        moduleId,
        data: { title, type, order: nextOrder, content: { fields: [{id: 'f1', label: 'Question 1', type: 'text', required: true}] } }
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if(!o) reset(); }}>
      <DialogTrigger asChild>
        <Button size="sm" variant="secondary"><Plus className="h-4 w-4 mr-2" /> Add Material</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add Material to Module</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSave} className="space-y-4 pt-4">
          <div className="space-y-2">
            <Label>Type</Label>
            <Select value={type} onValueChange={(v: any) => setType(v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pdf">PDF Document</SelectItem>
                <SelectItem value="checklist">Interactive Checklist</SelectItem>
                <SelectItem value="form">Form / Quiz</SelectItem>
              </SelectContent>
            </Select>
          </div>
          
          <div className="space-y-2">
            <Label>Title</Label>
            <Input value={title} onChange={e => setTitle(e.target.value)} required placeholder="e.g. Reading Assignment 1" />
          </div>

          {type === "pdf" && (
            <div className="space-y-2">
              <Label>PDF File</Label>
              <Input 
                type="file" 
                accept="application/pdf"
                ref={fileInputRef}
                onChange={e => setFile(e.target.files?.[0] || null)}
                required
              />
              <p className="text-xs text-muted-foreground mt-1">Upload the PDF document for this material.</p>
            </div>
          )}

          <DialogFooter className="pt-4">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={isUploading || createMat.isPending}>
              {(isUploading || createMat.isPending) ? (
                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> {isUploading ? "Uploading..." : "Saving..."}</>
              ) : (
                "Create Material"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
