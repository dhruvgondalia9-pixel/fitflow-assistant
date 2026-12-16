import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Check, Loader2, Megaphone, MessageCircle, SkipForward, X } from "lucide-react";
import { toast } from "sonner";
import { WhatsAppDialog, type WhatsAppDraft } from "@/components/app/WhatsAppDialog";
import { EmptyState, PageHeader } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  CLIENT_STAGES,
  TEMPLATE_LABELS,
  fillTemplate,
  firstName,
  normalizePhone,
  stageLabel,
  templateWithLink,
  toggleLinkInText,
  type TemplateKey,
} from "@/lib/coach-rules";
import { buildMessage } from "@/lib/messages";
import { clientsQuery, settingsQuery, type Client } from "@/lib/queries";
import { logMessage, openWhatsApp } from "@/lib/whatsapp-send";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/broadcast")({
  head: () => ({
    meta: [
      { title: "Message many clients — Elevate Coach Desk" },
      { name: "description", content: "Send the same WhatsApp message to several clients, each with their own name." },
      { property: "og:title", content: "Message many clients — Elevate Coach Desk" },
      { property: "og:description", content: "Send the same WhatsApp message to several clients, each with their own name." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BroadcastPage,
});

const BULK_TEMPLATES: (TemplateKey | "custom")[] = ["workout", "onboarding", "noshow", "unr_checkin", "unr_consultation", "unr_restart", "unr_support", "custom"];
const CUSTOM_DEFAULT = "Hi {first_name}! 👋 ";

function BroadcastPage() {
  const queryClient = useQueryClient();
  const { data: clients = [], isLoading } = useQuery(clientsQuery);
  const { data: settings } = useQuery(settingsQuery);
  const [template, setTemplate] = useState<TemplateKey | "custom">("workout");
  const [custom, setCustom] = useState(CUSTOM_DEFAULT);
  const [stage, setStage] = useState("all");
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [queue, setQueue] = useState<Client[] | null>(null);
  const [index, setIndex] = useState(0);
  const [done, setDone] = useState<Set<string>>(new Set());
  const [addLink, setAddLink] = useState(false);
  const [draft, setDraft] = useState<WhatsAppDraft | null>(null);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return clients.filter(
      (c) => (stage === "all" || (stage === "unr" ? c.is_unresponsive : c.stage === stage)) && (!s || c.full_name.toLowerCase().includes(s) || (c.ehr_id ?? "").includes(s)),
    );
  }, [clients, q, stage]);
  const sendable = (c: Client) => normalizePhone(c.phone).length >= 11;

  function textFor(c: Client) {
    if (!settings) return "";
    const link = addLink ? settings.defaultZoomLink : null;
    if (template === "custom") {
      return toggleLinkInText(fillTemplate(templateWithLink(custom, !!link), {
        first_name: firstName(c.full_name),
        coach_first_name: settings.coachFirstName,
        link: link ?? "",
      }), settings.defaultZoomLink ?? "", addLink);
    }
    return buildMessage(template, settings, { clientName: c.full_name, link, addLink });
  }

  function toggle(id: string) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  }

  const shownSendable = shown.filter(sendable);
  const allShownSelected = shownSendable.length > 0 && shownSendable.every((c) => selected.has(c.id));
  const chosen = clients.filter((c) => selected.has(c.id));
  const preview = chosen[0] ?? shownSendable[0];

  function start() {
    if (!chosen.length) return;
    setQueue(chosen);
    setIndex(0);
    setDone(new Set());
    setAddLink(false);
  }

  async function sendCurrent() {
    if (!queue) return;
    const c = queue[index];
    if (!c) return;
    const text = textFor(c);
    setAddLink(false);
    openWhatsApp(normalizePhone(c.phone), text);
    setDone(new Set(done).add(c.id));
    setIndex(index + 1);
    await logMessage({ clientId: c.id, kind: template === "custom" ? "bulk" : template, body: text });
    queryClient.invalidateQueries({ queryKey: ["clients"] });
  }

  function finish() {
    toast.success(`Opened ${done.size} ${done.size === 1 ? "chat" : "chats"}`);
    setQueue(null);
    setSelected(new Set());
  }

  if (queue) {
    const current = queue[index];
    return (
      <div className="mx-auto max-w-xl">
        <PageHeader eyebrow={`${template === "custom" ? "Custom message" : TEMPLATE_LABELS[template]}`} title="Sending one by one" />
        <Progress value={(index / queue.length) * 100} className="mb-2 h-2" />
        <p className="mb-6 text-sm text-muted-foreground">
          {Math.min(index, queue.length)} of {queue.length} opened. After you tap send in WhatsApp, come back here for the next one.
        </p>
        {current ? (
          <div className="surface-card animate-rise space-y-4 p-5" key={current.id}>
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="eyebrow">Next</p>
                <p className="font-display text-2xl font-bold">{current.full_name}</p>
                <p className="tabular text-xs text-muted-foreground">+{normalizePhone(current.phone)}</p>
              </div>
              <span className="tabular text-sm font-bold text-muted-foreground">
                {index + 1}/{queue.length}
              </span>
            </div>
            <p className="max-h-60 overflow-y-auto whitespace-pre-wrap rounded-lg bg-muted/60 p-3 text-sm">{textFor(current)}</p>
            <Button variant="outline" onClick={() => setDraft({ title: `Message · ${current.full_name}`, kind: template === "custom" ? "bulk" : template, text: textFor(current), clientId: current.id, clientName: current.full_name, phone: current.phone, link: settings?.defaultZoomLink ?? null })}>Edit / Rephrase message</Button>
            <label className="zoom-link-toggle">
              <Checkbox checked={addLink} disabled={!settings?.defaultZoomLink} onCheckedChange={(v) => setAddLink(v === true)} /> Add Zoom link
            </label>
            <div className="flex flex-wrap gap-2">
              <Button variant="whatsapp" size="lg" className="flex-1" onClick={sendCurrent}>
                <MessageCircle /> Open WhatsApp for {firstName(current.full_name)}
              </Button>
              <Button variant="outline" size="lg" onClick={() => { setIndex(index + 1); setAddLink(false); }}>
                <SkipForward /> Skip
              </Button>
            </div>
          </div>
        ) : (
          <div className="surface-card p-6 text-center">
            <Check className="mx-auto size-10 text-success" />
            <p className="mt-2 font-display text-xl font-bold">All done</p>
            <p className="text-sm text-muted-foreground">{done.size} chats opened.</p>
          </div>
        )}
        <WhatsAppDialog draft={draft} onClose={() => setDraft(null)} onSent={() => { if (current) { setDone(new Set(done).add(current.id)); setIndex(index + 1); setAddLink(false); } }} />
        <div className="mt-4 flex justify-end">
          <Button variant="ghost" onClick={finish}>
            <X /> {current ? "Stop" : "Close"}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader eyebrow="Bulk message" title="Message many clients">
        <Button variant="energy" onClick={start} disabled={!chosen.length || !settings}>
          <Megaphone /> Start sending ({chosen.length})
        </Button>
      </PageHeader>

      <div className="grid grid-cols-1 gap-6 [&>*]:min-w-0 lg:grid-cols-[1.2fr_1fr]">
        <section className="space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row">
            <Input placeholder="Search name or EHR ID…" value={q} onChange={(e) => setQ(e.target.value)} className="sm:max-w-xs" />
            <div className="flex flex-wrap gap-1.5">
              {[{ value: "all", label: "All" }, { value: "unr", label: "UNR" }, ...CLIENT_STAGES].map((s) => (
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
          {isLoading ? (
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          ) : clients.length === 0 ? (
            <EmptyState title="No clients yet">Add or import clients on the Clients page first.</EmptyState>
          ) : (
            <div className="surface-card divide-y divide-border overflow-hidden">
              <label className="flex cursor-pointer items-center gap-3 bg-muted/40 px-4 py-2.5 text-sm font-semibold">
                <Checkbox
                  checked={allShownSelected}
                  onCheckedChange={(v) => {
                    const next = new Set(selected);
                    for (const c of shownSendable) {
                      if (v) next.add(c.id);
                      else next.delete(c.id);
                    }
                    setSelected(next);
                  }}
                />
                Select all shown ({shownSendable.length})
              </label>
              {shown.map((c) => (
                <label
                  key={c.id}
                  className={cn("flex items-center gap-3 px-4 py-3", sendable(c) ? "cursor-pointer" : "opacity-50")}
                >
                  <Checkbox checked={selected.has(c.id)} disabled={!sendable(c)} onCheckedChange={() => toggle(c.id)} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{c.full_name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {stageLabel(c.stage)} · {sendable(c) ? `+${normalizePhone(c.phone)}` : "no WhatsApp number"}
                    </span>
                  </span>
                </label>
              ))}
              {shown.length === 0 && <p className="p-6 text-sm text-muted-foreground">No clients match.</p>}
            </div>
          )}
        </section>

        <section className="surface-card h-fit space-y-4 p-5 lg:sticky lg:top-6">
          <div className="space-y-1.5">
            <Label>Message</Label>
            <Select value={template} onValueChange={(v) => setTemplate(v as TemplateKey | "custom")}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {BULK_TEMPLATES.map((k) => (
                  <SelectItem key={k} value={k}>
                    {k === "custom" ? "Write my own" : TEMPLATE_LABELS[k]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {template === "custom" && (
            <div className="space-y-1.5">
              <Label htmlFor="bulk-custom">Your message</Label>
              <Textarea id="bulk-custom" rows={6} value={custom} onChange={(e) => setCustom(e.target.value)} />
              <p className="text-xs text-muted-foreground">
                Write <span className="font-mono">{"{first_name}"}</span> and each client gets their own name.
              </p>
            </div>
          )}
          {(
            <label className="zoom-link-toggle">
              <Checkbox checked={addLink} disabled={!settings?.defaultZoomLink} onCheckedChange={(v) => setAddLink(v === true)} /> Add Zoom link
            </label>
          )}
          <div>
            <p className="eyebrow mb-1.5">Preview{preview ? ` · ${preview.full_name}` : ""}</p>
            <p className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-lg bg-muted/60 p-3 text-sm">
              {preview ? textFor(preview) : "Pick clients to see a preview."}
            </p>
          </div>
          <Button variant="energy" className="w-full" onClick={start} disabled={!chosen.length || !settings}>
            Start sending to {chosen.length} {chosen.length === 1 ? "client" : "clients"} <ArrowRight />
          </Button>
          <p className="text-xs text-muted-foreground">
            WhatsApp opens for one client at a time with the message filled in — you tap send, come back, and open the next.
          </p>
        </section>
      </div>
    </div>
  );
}
