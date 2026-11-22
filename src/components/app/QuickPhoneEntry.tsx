import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { normalizePhone } from "@/lib/coach-rules";
import type { Client } from "@/lib/queries";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

/** Fast entry of WhatsApp numbers for clients that have none: type, press Enter, next client. */
export function QuickPhoneEntry({ open, onClose, clients }: { open: boolean; onClose: () => void; clients: Client[] }) {
  const queryClient = useQueryClient();
  // Freeze the list when the dialog opens so rows don't jump away while typing.
  const [list, setList] = useState<Client[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    if (open) {
      setList(clients.filter((c) => !c.phone).sort((a, b) => a.full_name.localeCompare(b.full_name)));
      setValues({});
      setSaved({});
      setQ("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? list.filter((c) => c.full_name.toLowerCase().includes(s) || (c.ehr_id ?? "").includes(s)) : list;
  }, [list, q]);

  async function save(c: Client, focusNext: boolean) {
    const raw = values[c.id] ?? "";
    const digits = normalizePhone(raw);
    if (!raw.trim() || digits === saved[c.id]) {
      if (focusNext) next(c.id);
      return;
    }
    if (digits.length < 11) {
      toast.error(`Number for ${c.full_name} looks too short`);
      return;
    }
    setSavingId(c.id);
    const { error } = await supabase.from("clients").update({ phone: digits }).eq("id", c.id);
    setSavingId(null);
    if (error) {
      toast.error(error.message);
      return;
    }
    setSaved((s) => ({ ...s, [c.id]: digits }));
    queryClient.invalidateQueries({ queryKey: ["clients"] });
    if (focusNext) next(c.id);
  }

  function next(id: string) {
    const i = shown.findIndex((c) => c.id === id);
    const n = shown.slice(i + 1).find((c) => !saved[c.id]);
    if (n) inputs.current[n.id]?.focus();
  }

  const doneCount = Object.keys(saved).length;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex max-h-[90vh] max-w-lg flex-col">
        <DialogHeader>
          <DialogTitle>Add WhatsApp numbers</DialogTitle>
          <DialogDescription>
            Type a number and press Enter — it saves and jumps to the next client. 10-digit Indian numbers get +91 added.
          </DialogDescription>
        </DialogHeader>
        <Input placeholder="Find a client…" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="-mx-1 min-h-0 flex-1 divide-y divide-border overflow-y-auto px-1">
          {shown.map((c) => (
            <div key={c.id} className="flex items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{c.full_name}</p>
                <p className="tabular text-xs text-muted-foreground">EHR {c.ehr_id ?? "—"}</p>
              </div>
              <Input
                ref={(el) => {
                  inputs.current[c.id] = el;
                }}
                aria-label={`WhatsApp number for ${c.full_name}`}
                inputMode="tel"
                placeholder="98765 43210"
                className="w-40"
                value={values[c.id] ?? ""}
                onChange={(e) => setValues((v) => ({ ...v, [c.id]: e.target.value }))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    save(c, true);
                  }
                }}
                onBlur={() => save(c, false)}
              />
              <span className="flex w-5 justify-center">
                {savingId === c.id ? (
                  <Loader2 className="size-4 animate-spin text-muted-foreground" />
                ) : saved[c.id] ? (
                  <Check className="size-4 text-primary" aria-label="Saved" />
                ) : null}
              </span>
            </div>
          ))}
          {shown.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Everyone has a number. 🎉</p>}
        </div>
        <DialogFooter className="items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            {doneCount} saved · {list.length - doneCount} left
          </p>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
