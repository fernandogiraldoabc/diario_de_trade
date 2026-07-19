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
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Save, Plus, GripVertical, FileText, AlignLeft, CheckSquare, Trash2, Edit2, UploadCloud, Loader2, X, Settings2, Lock, Unlock } from "lucide-react";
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
        toast({ description: "Curso atualizado com sucesso" });
        queryClient.invalidateQueries({ queryKey: getGetCourseQueryKey(courseId) });
      }
    }
  });

  const createModule = useCreateModule({
    mutation: {
      onSuccess: () => {
        setNewModuleOpen(false);
        setNewModuleTitle("");
        toast({ description: "Módulo adicionado" });
        queryClient.invalidateQueries({ queryKey: getGetCourseQueryKey(courseId) });
      }
    }
  });

  const updateModule = useUpdateModule({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetCourseQueryKey(courseId) });
      }
    }
  });

  const deleteModule = useDeleteModule({
    mutation: {
      onSuccess: () => {
        toast({ description: "Módulo excluído" });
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
  if (!course) return <div className="p-8 text-center text-muted-foreground">Curso não encontrado</div>;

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
            <h1 className="text-3xl font-serif font-bold tracking-tight">Editar Curso</h1>
            <p className="text-muted-foreground mt-1">Configure os detalhes e gerencie o conteúdo.</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 mr-4 bg-secondary/30 px-3 py-1.5 rounded-md">
            <Switch 
              checked={course.published} 
              onCheckedChange={(c) => updateCourse.mutate({ courseId, data: { published: c } })}
              disabled={updateCourse.isPending}
            />
            <span className="text-sm font-medium">{course.published ? "Publicado" : "Rascunho"}</span>
          </div>
          <Button onClick={handleSaveCourse} disabled={updateCourse.isPending} className="hover-elevate">
            <Save className="mr-2 h-4 w-4" /> Salvar
          </Button>
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-8">
        <div className="md:col-span-1 space-y-6">
          <div className="bg-card border border-border/60 rounded-xl p-6 shadow-sm space-y-4 sticky top-6">
            <h2 className="font-serif text-lg font-semibold border-b border-border/40 pb-2">Informações básicas</h2>
            <div className="space-y-2">
              <Label>Título</Label>
              <Input value={title} onChange={e => setTitle(e.target.value)} className="bg-background" />
            </div>
            <div className="space-y-2">
              <Label>Descrição</Label>
              <Textarea value={desc} onChange={e => setDesc(e.target.value)} rows={6} className="bg-background resize-none" />
            </div>
          </div>
        </div>

        <div className="md:col-span-2 space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-2xl font-semibold">Conteúdo</h2>
            <Dialog open={newModuleOpen} onOpenChange={setNewModuleOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" size="sm" className="bg-background"><Plus className="mr-2 h-4 w-4" /> Adicionar módulo</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Novo Módulo</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleAddModule} className="space-y-4 pt-4">
                  <div className="space-y-2">
                    <Label>Título do módulo</Label>
                    <Input value={newModuleTitle} onChange={e => setNewModuleTitle(e.target.value)} required placeholder="ex.: Capítulo 1: Introdução" />
                  </div>
                  <DialogFooter>
                    <Button type="button" variant="ghost" onClick={() => setNewModuleOpen(false)}>Cancelar</Button>
                    <Button type="submit" disabled={createModule.isPending}>Adicionar módulo</Button>
                  </DialogFooter>
                </form>
              </DialogContent>
            </Dialog>
          </div>

          {course.modules.length === 0 ? (
            <div className="py-12 text-center border-2 border-dashed border-border/50 rounded-xl bg-secondary/10">
              <p className="text-muted-foreground">Nenhum módulo ainda. Crie um para começar a montar seu curso.</p>
            </div>
          ) : (
            <Accordion type="multiple" defaultValue={course.modules.map(m => m.id.toString())} className="space-y-4">
              {course.modules.map((module, mIdx) => (
                <AccordionItem key={module.id} value={module.id.toString()} className="border border-border/60 rounded-xl bg-card overflow-hidden shadow-sm">
                  <AccordionTrigger className="px-5 py-4 hover:no-underline hover:bg-secondary/20 transition-colors">
                    <div className="flex items-center gap-3 text-left flex-1 min-w-0">
                      <div className="text-sm font-medium text-primary bg-primary/10 px-2 py-0.5 rounded shrink-0">Mod {mIdx + 1}</div>
                      <span className="font-serif text-lg truncate">{module.title}</span>
                      <div className="ml-auto mr-4 shrink-0" onClick={e => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => updateModule.mutate({ moduleId: module.id, data: { isUnlocked: !module.isUnlocked } })}
                          className={cn(
                            "flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full border transition-colors",
                            module.isUnlocked
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                              : "bg-secondary text-muted-foreground border-border hover:bg-secondary/80"
                          )}
                          disabled={updateModule.isPending}
                        >
                          {module.isUnlocked
                            ? <><Unlock className="h-3 w-3" /> Liberado</>
                            : <><Lock className="h-3 w-3" /> Bloqueado</>
                          }
                        </button>
                      </div>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="px-5 pb-5 pt-2">
                    <div className="space-y-4">
                      {module.materials.length === 0 ? (
                        <p className="text-sm text-muted-foreground italic pl-2">Nenhum material neste módulo.</p>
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
                            if (confirm("Excluir este módulo e todos os seus materiais?")) {
                              deleteModule.mutate({ moduleId: module.id });
                            }
                          }}
                        >
                          <Trash2 className="h-4 w-4 mr-2" /> Excluir módulo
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

function EditChecklistDialog({ material, courseId }: { material: any; courseId: number }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<{ id: string; text: string }[]>([]);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const updateMat = useUpdateMaterial({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetCourseQueryKey(courseId) });
        toast({ description: "Checklist salvo!" });
        setOpen(false);
      },
    },
  });

  const openDialog = () => {
    const content = material.content as { items?: { id: string; text: string }[] } | null;
    setItems(content?.items?.length ? content.items : [{ id: Date.now().toString(), text: "" }]);
    setOpen(true);
  };

  const addItem = () =>
    setItems((prev) => [...prev, { id: Date.now().toString(), text: "" }]);

  const removeItem = (id: string) =>
    setItems((prev) => prev.filter((i) => i.id !== id));

  const updateItem = (id: string, text: string) =>
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, text } : i)));

  const handleSave = () => {
    const filtered = items.filter((i) => i.text.trim());
    if (!filtered.length) {
      toast({ variant: "destructive", description: "Adicione pelo menos um item." });
      return;
    }
    updateMat.mutate({ materialId: material.id, data: { content: { items: filtered } } });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={openDialog} title="Editar checklist">
          <Settings2 className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Editar Checklist — {material.title}</DialogTitle>
        </DialogHeader>
        <div className="space-y-2 max-h-80 overflow-y-auto py-2 pr-1">
          {items.map((item, idx) => (
            <div key={item.id} className="flex items-center gap-2">
              <Checkbox disabled className="shrink-0" />
              <Input
                value={item.text}
                onChange={(e) => updateItem(item.id, e.target.value)}
                placeholder={`Item ${idx + 1}`}
                className="flex-1"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted-foreground hover:text-destructive shrink-0"
                onClick={() => removeItem(item.id)}
                disabled={items.length === 1}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
        <Button type="button" variant="outline" size="sm" onClick={addItem} className="w-full">
          <Plus className="h-4 w-4 mr-2" /> Adicionar item
        </Button>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button>
          <Button onClick={handleSave} disabled={updateMat.isPending}>
            {updateMat.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const FIELD_TYPES = [
  { value: "text", label: "Texto curto" },
  { value: "textarea", label: "Texto longo" },
  { value: "number", label: "Número" },
  { value: "select", label: "Múltipla escolha" },
];

function EditFormDialog({ material, courseId }: { material: any; courseId: number }) {
  const [open, setOpen] = useState(false);
  const [fields, setFields] = useState<{ id: string; label: string; type: string; required: boolean; options?: string[] }[]>([]);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const updateMat = useUpdateMaterial({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetCourseQueryKey(courseId) });
        toast({ description: "Formulário salvo!" });
        setOpen(false);
      },
    },
  });

  const openDialog = () => {
    const content = material.content as { fields?: any[] } | null;
    setFields(
      content?.fields?.length
        ? content.fields
        : [{ id: Date.now().toString(), label: "", type: "text", required: true }],
    );
    setOpen(true);
  };

  const addField = () =>
    setFields((prev) => [
      ...prev,
      { id: Date.now().toString(), label: "", type: "text", required: true },
    ]);

  const removeField = (id: string) => setFields((prev) => prev.filter((f) => f.id !== id));

  const updateField = (id: string, patch: Partial<(typeof fields)[0]>) =>
    setFields((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)));

  const updateOptions = (id: string, raw: string) =>
    updateField(id, { options: raw.split("\n").map((s) => s.trim()).filter(Boolean) });

  const handleSave = () => {
    const filtered = fields.filter((f) => f.label.trim());
    if (!filtered.length) {
      toast({ variant: "destructive", description: "Adicione pelo menos uma pergunta." });
      return;
    }
    updateMat.mutate({ materialId: material.id, data: { content: { fields: filtered } } });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={openDialog} title="Editar formulário">
          <Settings2 className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Editar Formulário — {material.title}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 max-h-96 overflow-y-auto py-2 pr-1">
          {fields.map((field, idx) => (
            <div key={field.id} className="p-3 border border-border rounded-lg space-y-3 bg-secondary/20">
              <div className="flex items-center justify-between gap-2">
                <Badge variant="outline" className="text-[10px] shrink-0">#{idx + 1}</Badge>
                <Input
                  value={field.label}
                  onChange={(e) => updateField(field.id, { label: e.target.value })}
                  placeholder="Texto da pergunta"
                  className="flex-1"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-muted-foreground hover:text-destructive shrink-0"
                  onClick={() => removeField(field.id)}
                  disabled={fields.length === 1}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex-1">
                  <Select value={field.type} onValueChange={(v) => updateField(field.id, { type: v })}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {FIELD_TYPES.map((t) => (
                        <SelectItem key={t.value} value={t.value} className="text-xs">
                          {t.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                  <Checkbox
                    checked={field.required}
                    onCheckedChange={(v) => updateField(field.id, { required: !!v })}
                  />
                  Obrigatório
                </label>
              </div>
              {field.type === "select" && (
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Opções (uma por linha)</Label>
                  <Textarea
                    className="text-xs min-h-[80px]"
                    value={(field.options ?? []).join("\n")}
                    onChange={(e) => updateOptions(field.id, e.target.value)}
                    placeholder={"Opção A\nOpção B\nOpção C"}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
        <Button type="button" variant="outline" size="sm" onClick={addField} className="w-full">
          <Plus className="h-4 w-4 mr-2" /> Adicionar pergunta
        </Button>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button>
          <Button onClick={handleSave} disabled={updateMat.isPending}>
            {updateMat.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MaterialRow({ material, index, courseId }: { material: any, index: number, courseId: number }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  const deleteMat = useDeleteMaterial({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetCourseQueryKey(courseId) });
        toast({ description: "Material removido" });
      }
    }
  });

  const getIcon = () => {
    if (material.type === 'pdf') return <FileText className="h-4 w-4" />;
    if (material.type === 'form') return <AlignLeft className="h-4 w-4" />;
    return <CheckSquare className="h-4 w-4" />;
  };

  const getItemCount = () => {
    if (material.type === 'checklist') {
      const items = (material.content as { items?: any[] } | null)?.items ?? [];
      return items.length ? `${items.length} item${items.length > 1 ? 'ns' : ''}` : 'sem itens';
    }
    if (material.type === 'form') {
      const fields = (material.content as { fields?: any[] } | null)?.fields ?? [];
      return fields.length ? `${fields.length} pergunta${fields.length !== 1 ? 's' : ''}` : 'sem perguntas';
    }
    return null;
  };

  const subtitle = getItemCount();

  return (
    <div className="flex items-center gap-3 p-3 bg-background border border-border/50 rounded-lg group hover:border-primary/30 transition-colors">
      <GripVertical className="h-4 w-4 text-muted-foreground opacity-30 cursor-grab" />
      <div className="flex items-center justify-center w-8 h-8 rounded bg-secondary/50 text-muted-foreground shrink-0">
        {getIcon()}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-foreground truncate">{material.title}</p>
        <p className="text-[10px] uppercase tracking-wider text-muted-foreground mt-0.5">
          {material.type}{subtitle ? ` · ${subtitle}` : ''}
        </p>
      </div>
      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        {material.type === 'checklist' && (
          <EditChecklistDialog material={material} courseId={courseId} />
        )}
        {material.type === 'form' && (
          <EditFormDialog material={material} courseId={courseId} />
        )}
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-destructive"
          onClick={() => {
            if (confirm("Remover este material?")) {
              deleteMat.mutate({ materialId: material.id });
            }
          }}
        >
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
        toast({ description: "Material criado" });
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
        toast({ variant: "destructive", description: "Selecione um arquivo PDF" });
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
        toast({ variant: "destructive", description: "Falha ao enviar o arquivo" });
      }
    } else if (type === "checklist") {
      // Default empty checklist
      createMat.mutate({
        moduleId,
        data: { title, type, order: nextOrder, content: { items: [{id: '1', text: 'Novo item'}] } }
      });
    } else {
      // Default empty form
      createMat.mutate({
        moduleId,
        data: { title, type, order: nextOrder, content: { fields: [{id: 'f1', label: 'Pergunta 1', type: 'text', required: true}] } }
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if(!o) reset(); }}>
      <DialogTrigger asChild>
        <Button size="sm" variant="secondary"><Plus className="h-4 w-4 mr-2" /> Adicionar material</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Adicionar material ao módulo</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSave} className="space-y-4 pt-4">
          <div className="space-y-2">
            <Label>Tipo</Label>
            <Select value={type} onValueChange={(v: any) => setType(v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pdf">Documento PDF</SelectItem>
                <SelectItem value="checklist">Checklist Interativo</SelectItem>
                <SelectItem value="form">Formulário / Quiz</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Título</Label>
            <Input value={title} onChange={e => setTitle(e.target.value)} required placeholder="ex.: Leitura Complementar 1" />
          </div>

          {type === "pdf" && (
            <div className="space-y-2">
              <Label>Arquivo PDF</Label>
              <Input
                type="file"
                accept="application/pdf"
                ref={fileInputRef}
                onChange={e => setFile(e.target.files?.[0] || null)}
                required
              />
              <p className="text-xs text-muted-foreground mt-1">Envie o documento PDF para este material.</p>
            </div>
          )}

          <DialogFooter className="pt-4">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={isUploading || createMat.isPending}>
              {(isUploading || createMat.isPending) ? (
                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> {isUploading ? "Enviando..." : "Salvando..."}</>
              ) : (
                "Criar material"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
