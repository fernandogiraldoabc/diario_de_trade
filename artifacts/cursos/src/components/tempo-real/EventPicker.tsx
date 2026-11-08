import { useMemo, useState } from "react";
import type { RtCategory, RtEvent } from "@workspace/api-client-react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { KIND_LABEL } from "@/lib/tempo-real";

interface Props {
  events: RtEvent[];
  categories: RtCategory[];
  selected: RtEvent | null;
  onSelect: (event: RtEvent) => void;
  disabled?: boolean;
}

export function EventPicker({ events, categories, selected, onSelect, disabled }: Props) {
  const [open, setOpen] = useState(false);
  const groups = useMemo(() => {
    const catOrder = new Map(categories.map((c) => [c.id, c.position]));
    const byCat = new Map<number, { name: string; pos: number; items: RtEvent[] }>();
    for (const ev of events) {
      if (!ev.active || !ev.categoryActive) continue;
      const g = byCat.get(ev.categoryId) ?? { name: ev.categoryName, pos: catOrder.get(ev.categoryId) ?? 9999, items: [] };
      g.items.push(ev);
      byCat.set(ev.categoryId, g);
    }
    return [...byCat.entries()]
      .sort((a, b) => a[1].pos - b[1].pos || a[1].name.localeCompare(b[1].name))
      .map(([id, g]) => ({ id, ...g, items: g.items.sort((a, b) => a.position - b.position || a.name.localeCompare(b.name)) }));
  }, [events, categories]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          role="combobox"
          aria-expanded={open}
          data-testid="button-rt-pick-event"
          className="flex h-10 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 text-left text-sm transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
        >
          <span className={cn("truncate", !selected && "text-muted-foreground")}>{selected ? selected.name : "Pesquisar evento ou característica"}</span>
          <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(92vw,30rem)] p-0" align="start">
        <Command>
          <CommandInput placeholder="Digite parte do nome..." data-testid="input-rt-search-event" />
          <CommandList className="max-h-80">
            <CommandEmpty>Nenhum evento ativo encontrado.</CommandEmpty>
            {groups.map((g) => (
              <CommandGroup key={g.id} heading={g.name}>
                {g.items.map((ev) => (
                  <CommandItem
                    key={ev.id}
                    value={`${ev.name} ${g.name} ${ev.id}`}
                    onSelect={() => { onSelect(ev); setOpen(false); }}
                    data-testid={`option-rt-event-${ev.id}`}
                  >
                    <Check className={cn("mr-2 h-4 w-4", selected?.id === ev.id ? "opacity-100" : "opacity-0")} />
                    <span className="flex-1 truncate">{ev.name}</span>
                    <span className="ml-2 text-[11px] uppercase tracking-wide text-muted-foreground">{KIND_LABEL[ev.kind]}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
