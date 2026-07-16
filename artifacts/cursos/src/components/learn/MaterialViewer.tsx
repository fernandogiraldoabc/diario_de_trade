import { useState, useEffect, useRef } from "react";
import { Material } from "@workspace/api-client-react";
import { useGetFormResponse, useGetChecklistResponse, useSubmitFormResponse, useUpdateChecklistResponse, getGetFormResponseQueryKey, getGetChecklistResponseQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { FileText, Loader2, Save } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Progress } from "@radix-ui/react-progress";

interface MaterialViewerProps {
  material: Material;
  enrollmentId: number;
  isCompleted: boolean;
  onAutoMarkComplete: () => void;
}

export function MaterialViewer({ material, enrollmentId, isCompleted, onAutoMarkComplete }: MaterialViewerProps) {
  if (material.type === "pdf") {
    return <PdfViewer material={material} />;
  }
  if (material.type === "form") {
    return <FormViewer material={material} enrollmentId={enrollmentId} onAutoMarkComplete={onAutoMarkComplete} />;
  }
  if (material.type === "checklist") {
    return <ChecklistViewer material={material} enrollmentId={enrollmentId} isCompleted={isCompleted} onAutoMarkComplete={onAutoMarkComplete} />;
  }
  return <div className="p-8 text-center text-muted-foreground">Unsupported material type</div>;
}

function PdfViewer({ material }: { material: Material }) {
  if (!material.fileUrl) {
    return <div className="p-12 flex flex-col items-center justify-center text-center h-full">
      <FileText className="h-12 w-12 text-muted-foreground opacity-20 mb-4" />
      <p className="text-muted-foreground">PDF file not available.</p>
    </div>;
  }
  
  return (
    <iframe 
      src={`/api/storage/objects${material.fileUrl}`} 
      className="w-full h-full min-h-[600px] border-0" 
      title={material.title} 
    />
  );
}

function FormViewer({ material, enrollmentId, onAutoMarkComplete }: { material: Material, enrollmentId: number, onAutoMarkComplete: () => void }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const content = material.content as any;
  const fields = content?.fields || [];
  
  const { data: responseData, isLoading } = useGetFormResponse(material.id, {
    query: { enabled: !!material.id }
  });
  
  const submitForm = useSubmitFormResponse({
    mutation: {
      onSuccess: () => {
        toast({ description: "Response saved successfully." });
        queryClient.invalidateQueries({ queryKey: getGetFormResponseQueryKey(material.id) });
        onAutoMarkComplete();
      },
      onError: () => {
        toast({ variant: "destructive", description: "Failed to save response." });
      }
    }
  });

  const [formData, setFormData] = useState<Record<string, string>>({});
  
  useEffect(() => {
    if (responseData?.response) {
      setFormData(responseData.response as Record<string, string>);
    }
  }, [responseData]);

  if (isLoading) return <div className="p-12 flex justify-center"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitForm.mutate({ 
      materialId: material.id, 
      data: { enrollmentId, response: formData } 
    });
  };

  return (
    <div className="p-8 md:p-12 overflow-y-auto h-full">
      <div className="max-w-2xl mx-auto">
        <h2 className="text-3xl font-serif font-semibold mb-8 text-foreground">{material.title}</h2>
        <form onSubmit={handleSubmit} className="space-y-8">
          {fields.map((field: any) => (
            <div key={field.id} className="space-y-3">
              <Label htmlFor={field.id} className="text-base font-medium">
                {field.label} {field.required && <span className="text-destructive">*</span>}
              </Label>
              
              {field.type === 'text' && (
                <Input 
                  id={field.id}
                  value={formData[field.id] || ''} 
                  onChange={e => setFormData(p => ({ ...p, [field.id]: e.target.value }))}
                  required={field.required}
                  className="bg-background"
                />
              )}
              
              {field.type === 'textarea' && (
                <Textarea 
                  id={field.id}
                  value={formData[field.id] || ''} 
                  onChange={e => setFormData(p => ({ ...p, [field.id]: e.target.value }))}
                  required={field.required}
                  className="min-h-[120px] bg-background"
                />
              )}
              
              {field.type === 'radio' && field.options && (
                <RadioGroup 
                  value={formData[field.id] || ''} 
                  onValueChange={val => setFormData(p => ({ ...p, [field.id]: val }))}
                  required={field.required}
                >
                  <div className="space-y-2 mt-2">
                    {field.options.map((opt: string) => (
                      <div key={opt} className="flex items-center space-x-2">
                        <RadioGroupItem value={opt} id={`${field.id}-${opt}`} />
                        <Label htmlFor={`${field.id}-${opt}`} className="font-normal">{opt}</Label>
                      </div>
                    ))}
                  </div>
                </RadioGroup>
              )}
            </div>
          ))}
          
          <div className="pt-4 border-t border-border/50">
            <Button type="submit" disabled={submitForm.isPending}>
              {submitForm.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Submit Response
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ChecklistViewer({ material, enrollmentId, isCompleted, onAutoMarkComplete }: { material: Material, enrollmentId: number, isCompleted: boolean, onAutoMarkComplete: () => void }) {
  const queryClient = useQueryClient();
  const content = material.content as any;
  const items = content?.items || [];
  
  const { data: responseData, isLoading } = useGetChecklistResponse(material.id, {
    query: { enabled: !!material.id }
  });
  
  const updateChecklist = useUpdateChecklistResponse({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetChecklistResponseQueryKey(material.id) });
      }
    }
  });

  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  
  // Auto-save debouncer
  const saveTimeoutRef = useRef<NodeJS.Timeout>();

  useEffect(() => {
    if (responseData?.checkedItems) {
      setCheckedIds(new Set(responseData.checkedItems));
    }
  }, [responseData]);

  if (isLoading) return <div className="p-12 flex justify-center"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>;

  const handleToggle = (itemId: string, checked: boolean) => {
    const next = new Set(checkedIds);
    if (checked) next.add(itemId);
    else next.delete(itemId);
    
    setCheckedIds(next);
    
    // Auto-save logic
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = setTimeout(() => {
      const arr = Array.from(next);
      updateChecklist.mutate({ 
        materialId: material.id, 
        data: { enrollmentId, checkedItems: arr } 
      }, {
        onSuccess: () => {
          // If all items are checked and material wasn't complete, auto-mark it
          if (arr.length === items.length && items.length > 0 && !isCompleted) {
            onAutoMarkComplete();
          }
        }
      });
    }, 500);
  };

  const progress = items.length > 0 ? Math.round((checkedIds.size / items.length) * 100) : 0;

  return (
    <div className="p-8 md:p-12 overflow-y-auto h-full">
      <div className="max-w-2xl mx-auto">
        <h2 className="text-3xl font-serif font-semibold mb-6 text-foreground">{material.title}</h2>
        
        <div className="mb-8">
          <div className="flex justify-between text-sm font-medium mb-2 text-muted-foreground">
            <span>Progress</span>
            <span>{checkedIds.size} of {items.length} completed</span>
          </div>
          <Progress value={progress} className="h-2" />
        </div>

        <div className="space-y-4">
          {items.map((item: any) => (
            <label 
              key={item.id} 
              className="flex items-start gap-4 p-4 rounded-lg border border-border/60 bg-background hover:bg-secondary/20 transition-colors cursor-pointer"
            >
              <Checkbox 
                id={`check-${item.id}`}
                className="mt-1 shrink-0 h-5 w-5 rounded-sm" 
                checked={checkedIds.has(item.id)}
                onCheckedChange={(checked) => handleToggle(item.id, checked === true)}
              />
              <span className={`text-base leading-relaxed ${checkedIds.has(item.id) ? 'text-muted-foreground line-through' : 'text-foreground'}`}>
                {item.text}
              </span>
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}
