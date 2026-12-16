import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { setCallStatus, type CallDTO } from "@/lib/calendar.functions";
import { TEMPLATE_LABELS, normalizePhone, firstName, callOutcomePatch, type CallOutcome, type TemplateKey } from "@/lib/coach-rules";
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
  const statusMutation = useMutation({ mutationFn: (input: { data: { eventId: string; status: CallOutcome } }) => updateStatus(input) });
  const [draft, setDraft] = useState<WhatsAppDraft | null>(null);
  const [moving, setMoving] = useState<CallDTO | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  function refresh() {
    queryClient.invalidateQueries({ queryKey: ["monthly-calls"] });
    queryClient.invalidateQueries({ queryKey: ["calls"] });
    queryClient.invalidateQueries({ queryKey: ["missed"] });
    queryClient.invalidateQueries({ queryKey: ["activity"] });
  }

  function textFor(call: CallDTO, kind: TemplateKey, addLink: boolean, variation?: number) {
    if (!settings) return "";
    return buildMessage(kind, settings, { clientName: call.clientName, type: call.type, start: call.start, link: call.link, addLink, ...(variation === undefined ? {} : { variation }) });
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
  async function sendNow(call: CallDTO, kind: TemplateKey, addLink = false, requireSaved = false, variation?: number) {
    if (!settings) return false;
    const phone = normalizePhone(call.clientPhone);
    if (phone.length < 11) {
      edit(call, kind, addLink);
      return false;
    }
    const text = textFor(call, kind, addLink, variation);
    openWhatsApp(phone, text);
    await logMessage({ clientId: call.clientId, eventId: call.eventId, kind, body: text, requireSaved });
    toast.success(`${TEMPLATE_LABELS[kind]} ready for ${call.clientName} — tap send in WhatsApp`);
    refresh();
    return true;
  }

  async function setStatus(call: CallDTO, status: CallOutcome) {
    if (busyId) return;
    setBusyId(call.eventId);
    const nextStatus =
      status === "missed" ? "missed" : new Date(call.end).getTime() <= Date.now() || status !== "clear" ? "done" : new Date(call.start).getTime() <= Date.now() ? "live" : "upcoming";
    const color = callOutcomePatch(status, call.colorId, {});
    const patch = (old: unknown) => {
      if (!old || typeof old !== "object" || !("calls" in old)) return old;
      const o = old as { calls: CallDTO[] };
      return { ...o, calls: o.calls.map((c) => (c.eventId === call.eventId ? { ...c, status: nextStatus, colorId: "colorId" in color ? color.colorId : c.colorId } : c)) };
    };
    queryClient.setQueriesData({ queryKey: ["calls"] }, patch);
    queryClient.setQueriesData({ queryKey: ["missed"] }, patch);
    try {
      await statusMutation.mutateAsync({ data: { eventId: call.eventId, status } });
      refresh();
      if (status === "missed") {
        setDraft({ title: `Missed call · ${call.clientName}`, kind: "noshow", text: `Hey ${firstName(call.clientName)}, missed you on our call today! No worries at all — let me know when you're free today or tomorrow so we can reschedule your slot.`, clientId: call.clientId, clientName: call.clientName, phone: call.clientPhone, eventId: call.eventId, link: call.link });
        toast(`${call.clientName}'s call marked not done`, {
          description: "It's banana yellow in your Google Calendar too.",
          duration: 8000,
        });
      } else {
        toast.success(status === "clear" ? "Yellow mark removed" : `${call.clientName}'s call marked as done${status === "video" ? " (video)" : status === "audio" ? " (audio)" : ""}`);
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
