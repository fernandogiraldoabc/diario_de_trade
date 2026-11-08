import { Lightbulb } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export function ReminderNote({ text }: { text: string }) {
  if (!text.trim()) return <p className="text-sm italic text-muted-foreground">Sem lembrete para este evento.</p>;
  return (
    <div className="flex gap-2.5 rounded-md border-l-2 border-primary bg-primary/[0.06] px-3 py-2" data-testid="text-rt-reminder">
      <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
      <p className="whitespace-pre-wrap text-sm leading-snug">{text}</p>
    </div>
  );
}

/** Compact reminder trigger usable by touch and keyboard (not hover-only). */
export function ReminderButton({ text, testId }: { text: string; testId: string }) {
  if (!text.trim()) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-testid={testId}
          aria-label="Ver lembrete"
          className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-xs font-medium text-primary hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Lightbulb className="h-3.5 w-3.5" /> Lembrete
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-72 text-sm whitespace-pre-wrap" align="end">{text}</PopoverContent>
    </Popover>
  );
}
