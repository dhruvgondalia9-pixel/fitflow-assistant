import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Check, Loader2, MessageCircle, Plus, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { clientsQuery, settingsQuery, unrLogQuery, type Client } from "@/lib/queries";
import { TEMPLATE_LABELS, UNR_TEMPLATES, istDateKey, type TemplateKey } from "@/lib/coach-rules";
import { buildMessage } from "@/lib/messages";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, PageHeader } from "@/components/app/PageHeader";
import { WhatsAppDialog, type WhatsAppDraft } from "@/components/app/WhatsAppDialog";

export const Route = createFileRoute("/_authenticated/unr")({
  head: () => ({ meta: [
    { title: "UNR follow-ups — Elevate Coach Desk" },
    { name: "description", content: "Daily WhatsApp follow-ups for clients who haven't responded." },
    { property: "og:title", content: "UNR follow-ups — Elevate Coach Desk" },
    { property: "og:description", content: "Check in with unresponsive clients and track today's opened reminders." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  loader: ({ context }) => Promise.all([
    context.queryClient.ensureQueryData(clientsQuery),
    context.queryClient.ensureQueryData(settingsQuery),
    context.queryClient.ensureQueryData(unrLogQuery(istDateKey())),
  ]),
  component: UnrPage,
});

function UnrPage() {
  const queryClient = useQueryClient();
  const { data: clients } = useSuspenseQuery(clientsQuery);
  const { data: settings } = useSuspenseQuery(settingsQuery);
  const { data: logs } = useSuspenseQuery(unrLogQuery(istDateKey()));
  const [search, setSearch] = useState("");
  const [dueOnly, setDueOnly] = useState(false);
  const [kind, setKind] = useState<TemplateKey>("unr_checkin");
  const [draft, setDraft] = useState<WhatsAppDraft | null>(null);
  const [adding, setAdding] = useState(false);
  const [addSearch, setAddSearch] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const opened = new Set(logs.map((log) => log.client_id));
  const members = clients.filter((client) => client.is_unresponsive);
  const filtered = members.filter((client) => (!dueOnly || !opened.has(client.id)) &&
    `${client.full_name} ${client.ehr_id ?? ""} ${client.phone ?? ""}`.toLowerCase().includes(search.toLowerCase().trim()));
  const available = clients.filter((client) => !client.is_unresponsive && `${client.full_name} ${client.ehr_id ?? ""}`.toLowerCase().includes(addSearch.toLowerCase().trim()));

  async function setMembership(ids: string[], value: boolean) {
    if (!ids.length) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.from("clients").update({ is_unresponsive: value }).in("id", ids).select("id");
      if (error) throw error;
      if (data.length !== ids.length) throw new Error("Some clients could not be updated. Please refresh and try again.");
      await queryClient.invalidateQueries({ queryKey: ["clients"] });
      if (value) { setAdding(false); setSelected(new Set()); }
      toast.success(value ? `${ids.length} added to UNR` : "Client marked responsive");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not update the UNR list."); }
    finally { setBusy(false); }
  }

  function message(client: Client) {
    setDraft({ title: `${TEMPLATE_LABELS[kind]} · ${client.full_name}`, kind,
      text: buildMessage(kind, settings, { clientName: client.full_name }), clientId: client.id,
      clientName: client.full_name, phone: client.phone, link: settings.defaultZoomLink });
  }

  return <div>
    <PageHeader eyebrow={`${members.length} unresponsive clients`} title="UNR follow-ups">
      <Button variant="energy" size="sm" onClick={() => setAdding(true)}><Plus /> Add clients</Button>
    </PageHeader>
    <div className="mb-5 flex flex-wrap gap-x-6 gap-y-2 border-b border-border pb-4 text-sm">
      <span><b>{members.filter((client) => !opened.has(client.id)).length}</b> due today</span>
      <span className="text-success"><b>{members.filter((client) => opened.has(client.id)).length}</b> chats opened today</span>
    </div>
    <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center">
      <Input aria-label="Search UNR clients" placeholder="Search name or EHR ID…" value={search} onChange={(event) => setSearch(event.target.value)} className="lg:max-w-xs" />
      <Select value={kind} onValueChange={(value) => setKind(value as TemplateKey)}>
        <SelectTrigger aria-label="UNR message template" className="lg:w-64"><SelectValue /></SelectTrigger>
        <SelectContent>{UNR_TEMPLATES.map((key) => <SelectItem key={key} value={key}>{TEMPLATE_LABELS[key]}</SelectItem>)}</SelectContent>
      </Select>
      <label className="flex items-center gap-2 whitespace-nowrap text-sm"><Checkbox checked={dueOnly} onCheckedChange={(value) => setDueOnly(value === true)} /> Due today only</label>
    </div>
    {members.length === 0 ? <EmptyState title="No UNR clients yet">Add the clients you'd like to follow up with.</EmptyState> : <div className="space-y-3">
      {filtered.map((client) => <div key={client.id} className="surface-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1"><h2 className="break-words font-semibold">{client.full_name}</h2>
          <p className="text-xs text-muted-foreground">EHR {client.ehr_id ?? "—"} · {client.phone ? `+${client.phone}` : "No number saved"}</p>
          {opened.has(client.id) && <p className="mt-1 flex items-center gap-1 text-xs text-success"><Check className="size-3" /> Chat opened today</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant={opened.has(client.id) ? "outline" : "whatsapp"} onClick={() => message(client)}><MessageCircle /> {opened.has(client.id) ? "Follow up again" : "Daily reminder"}</Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => void setMembership([client.id], false)}><UserCheck /> Responsive</Button>
        </div>
      </div>)}
      {filtered.length === 0 && <p className="py-8 text-sm text-muted-foreground">No clients match this view.</p>}
    </div>}
    <Dialog open={adding} onOpenChange={setAdding}><DialogContent className="max-h-[85vh] overflow-y-auto">
      <DialogHeader><DialogTitle>Add to UNR</DialogTitle><DialogDescription>Their coaching stage stays unchanged.</DialogDescription></DialogHeader>
      <Input aria-label="Find clients to add to UNR" placeholder="Search name or EHR ID…" value={addSearch} onChange={(event) => setAddSearch(event.target.value)} />
      <div className="max-h-72 overflow-y-auto">{available.map((client) => <label key={client.id} className="flex cursor-pointer items-center gap-3 border-b border-border py-3 text-sm">
        <Checkbox checked={selected.has(client.id)} onCheckedChange={(value) => setSelected((old) => { const next = new Set(old); if (value === true) next.add(client.id); else next.delete(client.id); return next; })} />
        <span className="min-w-0"><span className="block break-words font-medium">{client.full_name}</span><span className="text-xs text-muted-foreground">EHR {client.ehr_id ?? "—"}</span></span>
      </label>)}{available.length === 0 && <p className="py-5 text-sm text-muted-foreground">No clients match.</p>}</div>
      <DialogFooter><Button variant="outline" onClick={() => setAdding(false)}>Cancel</Button><Button disabled={busy || !selected.size} onClick={() => void setMembership([...selected], true)}>{busy && <Loader2 className="animate-spin" />} Add ({selected.size})</Button></DialogFooter>
    </DialogContent></Dialog>
    <WhatsAppDialog draft={draft} onClose={() => setDraft(null)} onSent={() => void queryClient.invalidateQueries({ queryKey: ["unr-log"] })} />
  </div>;
}