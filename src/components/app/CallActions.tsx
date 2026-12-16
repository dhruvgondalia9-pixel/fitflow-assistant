import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { setCallStatus, type CallDTO } from "@/lib/calendar.functions";
import { TEMPLATE_LABELS, normalizePhone, type TemplateKey } from "@/lib/coach-rules";
import { buildMessage } from "@/lib/messages";
import { settingsQuery } from "@/lib/queries";
import { logMessage, openWhatsApp } from "@/lib/whatsapp-send";
import { RescheduleDialog } from "./RescheduleDialog";
import { WhatsAppDialog, type WhatsAppDraft } from "./WhatsAppDialog";

export type CallActionsApi = ReturnType<typeof useCallActions>;

/** Shared actions for a call: one-tap messages, edit-then-send, reschedule, not-done marking. */
export function useCallActions() {
  const queryClient = useQueryClient();
  const { data: settings } = useQuery(settingsQuery);
  const updateStatus = useServerFn(setCallStatus);
  const [draft, setDraft] = useState<WhatsAppDraft | null>(null);
  const [moving, setMoving] = useState<CallDTO | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  function refresh() {
    queryClient.invalidateQueries({ queryKey: ["monthly-calls"] });
    queryClient.invalidateQueries({ queryKey: ["calls"] });
    queryClient.invalidateQueries({ queryKey: ["missed"] });
    queryClient.invalidateQueries({ queryKey: ["activity"] });
  }

  function textFor(call: CallDTO, kind: TemplateKey, addLink: boolean) {
    if (!settings) return "";
    return buildMessage(kind, settings, { clientName: call.clientName, type: call.type, start: call.start, link: call.link, addLink });
  }

  function edit(call: CallDTO, kind: TemplateKey, addLink = false) {
    if (!settings) return;
    setDraft({
      title: `${TEMPLATE_LABELS[kind]} · ${call.clientName}`,
      kind,
      text: textFor(call, kind, addLink),
      clientId: call.clientId,
      clientName: call.clientName,
      phone: call.clientPhone,
      eventId: call.eventId,
      link: call.link,
    });
  }

  /** One tap: opens WhatsApp straight away with the message filled in. */
  async function sendNow(call: CallDTO, kind: TemplateKey, addLink = false) {
    if (!settings) return;
    const phone = normalizePhone(call.clientPhone);
    if (phone.length < 11) {
      edit(call, kind, addLink);
      return;
    }
    const text = textFor(call, kind, addLink);
    openWhatsApp(phone, text);
    await logMessage({ clientId: call.clientId, eventId: call.eventId, kind, body: text });
    toast.success(`${TEMPLATE_LABELS[kind]} ready for ${call.clientName} — tap send in WhatsApp`);
    refresh();
  }

  async function setStatus(call: CallDTO, status: "missed" | "done" | "clear") {
    setBusyId(call.eventId);
    const nextStatus =
      status === "missed" ? "missed" : new Date(call.end).getTime() <= Date.now() || status === "done" ? "done" : new Date(call.start).getTime() <= Date.now() ? "live" : "upcoming";
    const patch = (old: unknown) => {
      if (!old || typeof old !== "object" || !("calls" in old)) return old;
      const o = old as { calls: CallDTO[] };
      return { ...o, calls: o.calls.map((c) => (c.eventId === call.eventId ? { ...c, status: nextStatus, colorId: status === "missed" ? "5" : null } : c)) };
    };
    queryClient.setQueriesData({ queryKey: ["calls"] }, patch);
    queryClient.setQueriesData({ queryKey: ["missed"] }, patch);
    try {
      await updateStatus({ data: { eventId: call.eventId, status } });
      refresh();
      if (status === "missed") {
        toast(`${call.clientName}'s call marked not done`, {
          description: "It's banana yellow in your Google Calendar too.",
          action: { label: "Send “didn't join”", onClick: () => edit({ ...call, status: "missed" }, "noshow") },
          duration: 8000,
        });
      } else {
        toast.success(`${call.clientName}'s call marked as done`);
      }
    } catch (e) {
      toast.error((e as Error).message);
      refresh();
    } finally {
      setBusyId(null);
    }
  }

  const dialogs = (
    <>
      <WhatsAppDialog draft={draft} onClose={() => setDraft(null)} />
      <RescheduleDialog
        call={moving}
        onClose={() => setMoving(null)}
        onDone={(call, result) => {
          setMoving(null);
          queryClient.invalidateQueries({ queryKey: ["monthly-calls"] });
          queryClient.invalidateQueries({ queryKey: ["missed"] });
          queryClient.invalidateQueries({ queryKey: ["activity"] });
          if (!settings) return;
          setDraft({
            title: `Tell ${call.clientName} about the new time`,
            kind: "reschedule",
            text: buildMessage("reschedule", settings, {
              clientName: call.clientName,
              type: call.type,
              start: result.start,
              link: result.link ?? call.link,
            }),
            clientId: call.clientId,
            clientName: call.clientName,
            phone: call.clientPhone,
            eventId: result.eventId,
            link: result.link ?? call.link,
          });
        }}
      />
    </>
  );

  return { sendNow, edit, setStatus, reschedule: setMoving, busyId, dialogs };
}
