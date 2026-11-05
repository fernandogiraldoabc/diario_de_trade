import { useMemo, useState } from "react";
import type { PaTag } from "@workspace/api-client-react";
import { Check, ChevronsUpDown, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface Props {
  tags: PaTag[];
  selected: number[];
  onChange: (ids: number[]) => void;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  id?: string;
  testId?: string;
}

export function TagPicker({ tags, selected, onChange, placeholder = "Selecionar tags", disabled, invalid, id, testId = "tag-picker" }: Props) {
  const [open, setOpen] = useState(false);
  const byId = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);
  const sorted = useMemo(() => [...tags].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")), [tags]);
  const toggle = (tid: number) =>
    onChange(selected.includes(tid) ? selected.filter((x) => x !== tid) : [...selected, tid]);

  return (
    <div className="space-y-2">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            aria-invalid={invalid || undefined}
            disabled={disabled}
            data-testid={`button-${testId}`}
            className={cn("w-full justify-between font-normal bg-card", invalid && "border-destructive")}
          >
            <span className="truncate text-muted-foreground">
              {selected.length ? `${selected.length} tag${selected.length > 1 ? "s" : ""} selecionada${selected.length > 1 ? "s" : ""}` : placeholder}
            </span>
            <ChevronsUpDown className="h-4 w-4 opacity-50 shrink-0" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="p-0 w-[--radix-popover-trigger-width] min-w-[260px]" align="start">
          <Command>
            <CommandInput placeholder="Buscar tag..." data-testid={`input-${testId}-search`} />
            <CommandList>
              <CommandEmpty>Nenhuma tag encontrada.</CommandEmpty>
              <CommandGroup>
                {sorted.map((t) => {
                  const on = selected.includes(t.id);
                  return (
                    <CommandItem key={t.id} value={`${t.name} ${t.id}`} onSelect={() => toggle(t.id)} data-testid={`option-${testId}-${t.id}`}>
                      <span className={cn("mr-2 flex h-4 w-4 items-center justify-center rounded-sm border border-primary/60", on && "bg-primary text-primary-foreground")}>
                        {on && <Check className="h-3 w-3" />}
                      </span>
                      <span className="truncate">{t.name}</span>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {selected.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Tags selecionadas">
          {selected.map((sid) => {
            const t = byId.get(sid);
            if (!t) return null;
            return (
              <li key={sid}>
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 text-primary pl-3 pr-1 py-0.5 text-xs font-medium animate-in fade-in zoom-in-95 duration-150">
                  {t.name}
                  <button
                    type="button"
                    onClick={() => toggle(sid)}
                    disabled={disabled}
                    aria-label={`Remover ${t.name}`}
                    data-testid={`button-remove-${testId}-${sid}`}
                    className="rounded-full p-1 hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
