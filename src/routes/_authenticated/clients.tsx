import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CalendarPlus, ChevronDown, Download, Loader2, MessageCircle, Pencil, Phone, Plus, Send } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, PageHeader } from "@/components/app/PageHeader";
import { QuickPhoneEntry } from "@/components/app/QuickPhoneEntry";
import { MonthlyCallProgress } from "@/components/app/MonthlyCallProgress";
import { useMonthlyCallCounts } from "@/lib/use-calls";
import { WhatsAppDialog, type WhatsAppDraft } from "@/components/app/WhatsAppDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { importClientsFromCalendar } from "@/lib/calendar.functions";
import {
  CLIENT_STAGES,
  CLIENT_TEMPLATES,
  TEMPLATE_LABELS,
  firstName,
  nextCallTypeForStage,
  normalizePhone,
  stageLabel,
  type TemplateKey,
  matchesMonthlyFilter,
} from "@/lib/coach-rules";
import { buildMessage } from "@/lib/messages";
import { clientsQuery, settingsQuery, type Client } from "@/lib/queries";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/clients")({
  validateSearch: (s: Record<string, unknown>): { q?: string; stage?: string; coverage?: string } => ({
    ...(typeof s["q"] === "string" ? { q: s["q"] } : {}),
    ...(typeof s["stage"] === "string" ? { stage: s["stage"] } : {}),
    ...(typeof s["coverage"] === "string" ? { coverage: s["coverage"] } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Clients — Elevate Coach Desk" },
      { name: "description", content: "Your client list with WhatsApp numbers, EHR IDs and stages." },
      { property: "og:title", content: "Clients — Elevate Coach Desk" },
      { property: "og:description", content: "Your client list with WhatsApp numbers, EHR IDs and stages." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ClientsPage,
});

type FormState = { id?: string; full_name: string; phone: string; ehr_id: string; stage: string; notes: string };
const EMPTY: FormState = { full_name: "", phone: "", ehr_id: "", stage: "new", notes: "" };

const STAGE_VARIANT: Record<string, "muted" | "warning" | "ob" | "demo" | "weekly" | "secondary"> = {
  new: "muted",
  onboarding_sent: "warning",
  ob_booked: "ob",
  demo: "demo",
  weekly: "weekly",
  paused: "secondary",
};

function ClientsPage() {
  const queryClient = useQueryClient();
  const runImport = useServerFn(importClientsFromCalendar);
  const { data: clients = [], isLoading } = useQuery(clientsQuery);
  const { data: settings } = useQuery(settingsQuery);
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const q = search.q ?? "";
  const stage = search.stage ?? "all";
  const coverage = search.coverage ?? "all";
  const monthly = useMonthlyCallCounts();
  const counts = monthly.isError ? undefined : monthly.data?.counts;
  const setQ = (q: string) => void navigate({ search: (old) => ({ ...old, q }) , replace: true });
  const setStage = (stage: string) => void navigate({ search: (old) => ({ ...old, stage }) });
  const [form, setForm] = useState<FormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [draft, setDraft] = useState<WhatsAppDraft | null>(null);
  const [phoneEntry, setPhoneEntry] = useState(false);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return clients.filter(
      (c) =>
        (stage === "all" || c.stage === stage) &&
        (coverage === "all" || (!!counts && matchesMonthlyFilter(counts[c.id]?.total ?? 0, coverage))) &&
        (!s || c.full_name.toLowerCase().includes(s) || (c.ehr_id ?? "").includes(s) || (c.phone ?? "").includes(s)),
    );
  }, [clients, q, stage, coverage, counts]);

  async function save() {
    if (!form || !form.full_name.trim()) return;
    setSaving(true);
    const row = {
      full_name: form.full_name.trim(),
      phone: normalizePhone(form.phone) || null,
      ehr_id: form.ehr_id.trim() || null,
      stage: form.stage,
      notes: form.notes.trim() || null,
    };
    const { error } = form.id
      ? await supabase.from("clients").update(row).eq("id", form.id)
      : await supabase.from("clients").insert(row);
    setSaving(false);
    if (error) {
      toast.error(error.code === "23505" ? "A client with this EHR ID already exists" : error.message);
      return;
    }
    toast.success(form.id ? "Client updated" : "Client added");
    setForm(null);
    queryClient.invalidateQueries({ queryKey: ["clients"] });
  }

  async function doImport() {
    setImporting(true);
    try {
      const r = await runImport();
      toast.success(
        r.created ? `Added ${r.created} clients from your calendar` : `All ${r.foundInCalendar} calendar clients are already here`,
      );
      queryClient.invalidateQueries({ queryKey: ["clients"] });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setImporting(false);
    }
  }

  async function toggleUnr(client: Client) {
    const { error } = await supabase.from("clients").update({ is_unresponsive: !client.is_unresponsive }).eq("id", client.id);
    if (error) { toast.error(error.message); return; }
    toast.success(client.is_unresponsive ? "Client removed from UNR" : "Client added to UNR");
    void queryClient.invalidateQueries({ queryKey: ["clients"] });
  }

  function message(c: Client, kind: TemplateKey | "custom") {
    if (!settings) return;
    setDraft({
      title: `${kind === "custom" ? "Message" : TEMPLATE_LABELS[kind]} · ${c.full_name}`,
      kind,
      text: kind === "custom" ? `Hi ${firstName(c.full_name)}! 👋 ` : buildMessage(kind, settings, { clientName: c.full_name }),
      clientId: c.id,
      clientName: c.full_name,
      phone: c.phone,
      link: settings.defaultZoomLink,
    });
  }

  const missingPhones = clients.filter((c) => !c.phone).length;

  return (
    <div>
      <PageHeader eyebrow={`${clients.length} clients`} title="Clients">
        <Button asChild variant="outline" size="sm">
          <Link to="/attention">Needs attention</Link>
        </Button>
        <Button variant="outline" size="sm" onClick={doImport} disabled={importing}>
          {importing ? <Loader2 className="animate-spin" /> : <Download />} Import from calendar
        </Button>
        <Button variant="energy" size="sm" onClick={() => setForm(EMPTY)}>
          <Plus /> Add client
        </Button>
      </PageHeader>

      {missingPhones > 0 && (
        <div className="mb-4 flex flex-col gap-2 rounded-lg bg-warning/20 px-4 py-2.5 text-sm text-warning-foreground sm:flex-row sm:items-center">
          <p className="flex-1">
            {missingPhones} {missingPhones === 1 ? "client has" : "clients have"} no WhatsApp number yet. Add it once and every message
            opens straight in their chat.
          </p>
          <Button size="sm" variant="outline" onClick={() => setPhoneEntry(true)}>
            <Phone /> Add numbers
          </Button>
        </div>
      )}

      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <Input placeholder="Search name, EHR ID or number…" value={q} onChange={(e) => setQ(e.target.value)} className="sm:max-w-xs" />
        <div className="flex flex-wrap gap-1.5">
          {[{ value: "all", label: "All" }, ...CLIENT_STAGES].map((s) => (
            <button
              key={s.value}
              onClick={() => setStage(s.value)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-semibold",
                stage === s.value ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-primary/50",
              )}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-2" aria-label="Monthly completion filters">
        {[['all', 'All Clients'], ['needs', 'Needs Calls (0 or 1 done)'], ['progress', 'In Progress (2 done)'], ['met', 'Goal Met (3+ done)']].map(([value, label]) => <Button key={value} size="sm" variant={coverage === value ? "energy" : "outline"} aria-pressed={coverage === value} onClick={() => void navigate({ search: (old) => ({ ...old, coverage: value ?? "all" }) })}>{label}</Button>)}
      </div>
      {monthly.isError && <p className="mb-4 text-sm text-destructive">Monthly counts unavailable. <Button size="sm" variant="outline" onClick={() => void monthly.refetch()}>Retry monthly counts</Button></p>}
      {coverage !== "all" && monthly.isPending && <p className="mb-4 text-sm text-muted-foreground">Loading monthly counts…</p>}

      {isLoading ? (
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      ) : clients.length === 0 ? (
        <EmptyState title="No clients yet">
          Click <b>Import from calendar</b> to pull everyone from your existing calls, or add a new client.
        </EmptyState>
      ) : (
        <div className="surface-card divide-y divide-border overflow-hidden">
          {filtered.map((c) => (
            <div key={c.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate font-semibold">{c.full_name}</p>
                  <Badge variant={STAGE_VARIANT[c.stage] ?? "muted"} className="rounded-full">
                    {stageLabel(c.stage)}
                  </Badge>
                  {c.is_unresponsive && <Badge variant="warning">UNR</Badge>}
                </div>
                <p className="tabular mt-0.5 text-xs text-muted-foreground">
                  EHR {c.ehr_id ?? "—"} · {c.phone ? `+${c.phone}` : <span className="text-warning-foreground">no number</span>}
                  {c.notes && <span> · {c.notes}</span>}
                </p>
                <MonthlyCallProgress clientId={c.id} ehrId={c.ehr_id ?? ""} />
              </div>
              <div className="flex flex-wrap gap-2">
                {counts && (counts[c.id]?.total ?? 0) <= 1 && <Button size="sm" variant="whatsapp" onClick={() => message(c, "checkin")}><MessageCircle /> Nudge WhatsApp</Button>}
                {(c.stage === "new" || c.stage === "onboarding_sent") && (
                  <Button size="sm" variant={c.onboarding_sent_at ? "outline" : "whatsapp"} onClick={() => message(c, "onboarding")}>
                    <Send /> {c.onboarding_sent_at ? "Resend introduction" : "Send introduction"}
                  </Button>
                )}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button size="sm" variant="soft">
                      <MessageCircle /> Message <ChevronDown />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {CLIENT_TEMPLATES.map((k) => (
                      <DropdownMenuItem key={k} onSelect={() => message(c, k)}>
                        {TEMPLATE_LABELS[k]}
                      </DropdownMenuItem>
                    ))}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => message(c, "custom")}>Write my own…</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => void toggleUnr(c)}>{c.is_unresponsive ? "Mark responsive · remove from UNR" : "Add to UNR follow-ups"}</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <Button asChild size="sm" variant="soft">
                  <Link to="/book" search={{ clientId: c.id, type: nextCallTypeForStage(c.stage) }}>
                    <CalendarPlus /> {counts && (counts[c.id]?.total ?? 0) <= 1 ? "Book Slot" : "Book"}
                  </Link>
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Edit ${c.full_name}`}
                  onClick={() =>
                    setForm({ id: c.id, full_name: c.full_name, phone: c.phone ?? "", ehr_id: c.ehr_id ?? "", stage: c.stage, notes: c.notes ?? "" })
                  }
                >
                  <Pencil />
                </Button>
              </div>
            </div>
          ))}
          {filtered.length === 0 && <p className="p-6 text-sm text-muted-foreground">No clients match.</p>}
        </div>
      )}

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{form?.id ? "Edit client" : "New client"}</DialogTitle>
          </DialogHeader>
          {form && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="c-name">Full name</Label>
                <Input id="c-name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="c-phone">WhatsApp number</Label>
                  <Input id="c-phone" inputMode="tel" placeholder="98765 43210" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="c-ehr">EHR ID</Label>
                  <Input id="c-ehr" value={form.ehr_id} onChange={(e) => setForm({ ...form, ehr_id: e.target.value })} />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Stage</Label>
                <Select value={form.stage} onValueChange={(v) => setForm({ ...form, stage: v })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CLIENT_STAGES.map((s) => (
                      <SelectItem key={s.value} value={s.value}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="c-notes">Notes</Label>
                <Textarea id="c-notes" rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setForm(null)}>
              Cancel
            </Button>
            <Button onClick={save} disabled={saving || !form?.full_name.trim()}>
              {saving && <Loader2 className="animate-spin" />} Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <WhatsAppDialog draft={draft} onClose={() => setDraft(null)} />
      <QuickPhoneEntry open={phoneEntry} onClose={() => setPhoneEntry(false)} clients={clients} />
    </div>
  );
}
