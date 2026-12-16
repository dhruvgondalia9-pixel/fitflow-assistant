import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BellRing, ChevronDown, SkipForward } from "lucide-react";
import { toast } from "sonner";
import type { CallDTO, TextTaskDTO } from "@/lib/calendar.functions";
import { istDateKey, normalizePhone, morningReminderCalls, MONTHLY_CALL_GOAL, type MonthlyCallCount } from "@/lib/coach-rules";
import { clientsQuery, settingsQuery, unrLogQuery } from "@/lib/queries";
import { buildMessage } from "@/lib/messages";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { WhatsAppDialog, type WhatsAppDraft } from "./WhatsAppDialog";
import type { CallActionsApi } from "./CallActions";

export function MorningBrief({ calls, texts, counts, loading, actions }: {
  calls: CallDTO[]; texts: TextTaskDTO[]; counts: Record<string, MonthlyCallCount> | undefined;
  loading: boolean; actions: CallActionsApi;
}) {
  const [expanded, setExpanded] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [opened, setOpened] = useState<string[]>([]);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [withLink, setWithLink] = useState(false);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<WhatsAppDraft | null>(null);
  const { data: clients, isError: clientsError } = useQuery(clientsQuery);
  const { data: logs, isError: logsError } = useQuery(unrLogQuery(istDateKey()));
  const { data: settings } = useQuery(settingsQuery);
  const pending = morningReminderCalls(calls, opened, skipped);
  const current = pending[0];
  const variation = current ? Math.max(0, calls.findIndex((c) => c.eventId === current.eventId)) % 4 : 0;
  const already = calls.filter((c) => c.sentKinds.includes("reminder") || opened.includes(c.eventId));
  const priority = counts ? calls.filter((c) => {
    const key = c.clientId ?? (c.ehrId ? `ehr:${c.ehrId}` : null);
    return key && (counts[key]?.total ?? 0) < MONTHLY_CALL_GOAL;
  }).length : null;
  const unr = clients && logs ? clients.filter((c) => c.is_unresponsive && c.stage !== "paused" && !logs.some((l) => l.client_id === c.id)).length : null;

  async function send() {
    if (!current || !settings || busy) return;
    if (normalizePhone(current.clientPhone).length < 11) {
      setDraft({ title: `Morning reminder · ${current.clientName}`, kind: "reminder", text: buildMessage("reminder", settings, { clientName: current.clientName, type: current.type, start: current.start, variation }), clientId: current.clientId, clientName: current.clientName, phone: current.clientPhone, eventId: current.eventId, link: current.link });
      return;
    }
    setBusy(true);
    try {
      if (await actions.sendNow(current, "reminder", withLink, true, variation)) {
        setOpened((old) => [...old, current.eventId]);
        setWithLink(false);
      }
    } catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  }

  return <>
    <section className="surface-card mb-5 p-4" aria-label="Morning Brief">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button className="flex min-h-11 items-center gap-2 text-left font-semibold" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          <BellRing className="size-5 text-primary" /> Morning Brief <span className="text-sm text-muted-foreground">9:00 AM IST</span><ChevronDown className="size-4" />
        </button>
        <Button variant="whatsapp" size="sm" disabled={loading || !settings} onClick={() => { setQueueOpen(true); setSkipped([]); setWithLink(false); }}>Start Morning Reminders</Button>
      </div>
      {expanded && <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[['Calls today', loading ? '—' : calls.length], ['Priority calls (<3)', priority ?? 'Unavailable'], ['Pending workout texts', loading ? '—' : texts.filter((t) => !t.sent).length], ['UNR needing follow-up', clientsError || logsError ? 'Unavailable' : unr ?? 'Loading…']].map(([label, value]) => <div key={label} className="rounded-xl border border-border bg-background/40 p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-xl font-bold">{value}</p></div>)}
      </div>}
    </section>
    <Dialog open={queueOpen && !draft} onOpenChange={setQueueOpen}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Morning reminder queue</DialogTitle><DialogDescription>Recommended at 9:00 AM IST. Open each chat here, then tap Send in WhatsApp. Opened does not confirm delivery.</DialogDescription></DialogHeader>
        <p className="text-sm font-semibold">{already.length} opened · {pending.length} remaining · {skipped.length} skipped</p>
        {current ? <div className="space-y-3">
          <h3 className="text-lg font-bold">{current.clientName}</h3>
          <p className="whitespace-pre-wrap rounded-xl bg-secondary p-4 text-sm">{settings && buildMessage("reminder", settings, { clientName: current.clientName, type: current.type, start: current.start, link: current.link, addLink: withLink, variation })}</p>
          <Button variant="outline" size="sm" onClick={() => { if (settings) setDraft({ title: `Morning reminder · ${current.clientName}`, kind: "reminder", text: buildMessage("reminder", settings, { clientName: current.clientName, type: current.type, start: current.start, variation }), clientId: current.clientId, clientName: current.clientName, phone: current.clientPhone, eventId: current.eventId, link: current.link }); }}>Edit / Rephrase reminder</Button>
          <label className="zoom-link-toggle"><Checkbox checked={withLink} disabled={!current.link} onCheckedChange={(v) => setWithLink(v === true)} /> Add Zoom link</label>
          <div className="flex flex-wrap gap-2"><Button variant="whatsapp" disabled={busy} onClick={() => void send()}>Open reminder in WhatsApp</Button><Button variant="outline" disabled={busy} onClick={() => { setSkipped((old) => [...old, current.eventId]); setWithLink(false); }}><SkipForward /> Skip for now</Button></div>
        </div> : <p className="rounded-xl bg-primary/10 p-4 font-semibold">All reminders reviewed. {skipped.length > 0 ? "Reopen the queue to revisit skipped calls." : "No reminders remaining."}</p>}
        {already.length > 0 && <details><summary className="cursor-pointer text-sm font-semibold">Already opened ({already.length})</summary><ul className="mt-2 space-y-1 text-sm text-muted-foreground">{already.map((c) => <li key={c.eventId}>{c.clientName}</li>)}</ul></details>}
      </DialogContent>
    </Dialog>
    <WhatsAppDialog draft={draft} onClose={() => setDraft(null)} onSent={() => { if (draft?.eventId) setOpened((old) => [...old, draft.eventId!]); setWithLink(false); }} />
  </>;
}