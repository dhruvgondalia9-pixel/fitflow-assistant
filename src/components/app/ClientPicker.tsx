import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronsUpDown } from "lucide-react";
import { clientsQuery } from "@/lib/queries";
import { stageLabel } from "@/lib/coach-rules";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export function ClientPicker({
  value,
  onChange,
  placeholder = "Choose a client",
  allowNone = false,
}: {
  value: string | null;
  onChange: (id: string | null) => void;
  placeholder?: string;
  allowNone?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const { data: clients = [] } = useQuery(clientsQuery);
  const selected = clients.find((c) => c.id === value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" role="combobox" aria-expanded={open} className="h-10 w-full justify-between font-medium">
          <span className={cn("truncate", !selected && "text-muted-foreground")}>
            {selected ? `${selected.full_name}${selected.ehr_id ? ` · ${selected.ehr_id}` : ""}` : placeholder}
          </span>
          <ChevronsUpDown className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
        <Command>
          <CommandInput placeholder="Search name or EHR ID…" />
          <CommandList>
            <CommandEmpty>No client found.</CommandEmpty>
            <CommandGroup>
              {allowNone && (
                <CommandItem value="__none" onSelect={() => { onChange(null); setOpen(false); }}>
                  <span className="text-muted-foreground">Not sure / new person</span>
                </CommandItem>
              )}
              {clients.map((c) => (
                <CommandItem
                  key={c.id}
                  value={`${c.full_name} ${c.ehr_id ?? ""}`}
                  onSelect={() => {
                    onChange(c.id);
                    setOpen(false);
                  }}
                >
                  <Check className={cn("mr-1", value === c.id ? "opacity-100" : "opacity-0")} />
                  <span className="flex-1 truncate">{c.full_name}</span>
                  <span className="text-xs text-muted-foreground">
                    {c.ehr_id} · {stageLabel(c.stage)}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
