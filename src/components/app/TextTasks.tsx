import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageCircle, Pencil } from "lucide-react";
import { toast } from "sonner";
import type { TextTaskDTO } from "@/lib/calendar.functions";
import { TEMPLATE_LABELS, formatTime12, normalizePhone } from "@/lib/coach-rules";
import { buildMessage } from "@/lib/messages";
import { matchesClientSearch } from "@/lib/utils";
import { clientsQuery, settingsQuery } from "@/lib/queries";
import { logMessage, openWhatsApp } from "@/lib/whatsapp-send";
import { Button } from "@/components/ui/button";
import { WhatsAppDialog, type WhatsAppDraft } from "./WhatsAppDialog";

/** Today's "Text - ..." calendar events that still need a message. Each one disappears once sent. */
export function TextTasks({ tasks, search = "" }: { tasks: TextTaskDTO[]; search?: string }) {
  const queryClient = useQueryClient();
  const { data: settings } = useQuery(settingsQuery);
  const { data: clients = [] } = useQuery(clientsQuery);
  const [done, setDone] = useState<string[]>([]);
  const [draft, setDraft] = useState<WhatsAppDraft | null>(null);
  const pending = tasks.filter((t) => !t.sent && !done.includes(t.eventId) && matchesClientSearch(t.clientName, clients.find((c) => c.id === t.clientId)?.ehr_id, search));
  if (!pending.length || !settings) return null;

  const finish = (id: string) => {
    setDone((d) => [...d, id]);
    queryClient.invalidateQueries({ queryKey: ["calls"] });
  };
  const textFor = (t: TextTaskDTO) => buildMessage(t.kind, settings, { clientName: t.clientName, variation: Math.max(0, tasks.findIndex((task) => task.eventId === t.eventId)) % 4 });
  const edit = (t: TextTaskDTO) =>
    setDraft({ title: `${TEMPLATE_LABELS[t.kind]} · ${t.clientName}`, kind: t.kind, text: textFor(t), clientId: t.clientId, clientName: t.clientName, phone: t.clientPhone, eventId: t.eventId, link: settings.defaultZoomLink });

  async function send(t: TextTaskDTO) {
    const phone = normalizePhone(t.clientPhone);
    if (phone.length < 11) return edit(t);
    const text = textFor(t);
    openWhatsApp(phone, text);
    await logMessage({ clientId: t.clientId, eventId: t.eventId, kind: t.kind, body: text });
    toast.success(`${TEMPLATE_LABELS[t.kind]} ready for ${t.clientName} — tap send in WhatsApp`);
    finish(t.eventId);
  }

  return (
    <section aria-label="Texts to send" className="mb-6">
      <h2 className="mb-2 text-base font-bold">Texts to send today · {pending.length}</h2>
      <ul className="grid gap-2 md:grid-cols-2">
        {pending.map((t) => (
          <li key={t.eventId} className="surface-card grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-3">
            <div className="min-w-0">
              <p className="truncate font-semibold">{t.clientName}</p>
              <p className="truncate text-xs text-muted-foreground">
                {TEMPLATE_LABELS[t.kind]} · {formatTime12(t.start)}{t.clientPhone ? "" : " · no number saved"}
              </p>
            </div>
            <div className="flex shrink-0 gap-1">
              <Button size="sm" variant="outline" aria-label={`Edit message for ${t.clientName}`} onClick={() => edit(t)}>
                <Pencil />
              </Button>
              <Button size="sm" variant="energy" onClick={() => send(t)}>
                <MessageCircle /> Send
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <WhatsAppDialog
        draft={draft}
        onClose={() => setDraft(null)}
        onSent={() => { if (draft?.eventId) finish(draft.eventId); }}
      />
    </section>
  );
}
