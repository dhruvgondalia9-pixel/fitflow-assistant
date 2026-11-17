import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { CallDTO } from "@/lib/calendar.functions";
import { buildMessage } from "@/lib/messages";
import { settingsQuery } from "@/lib/queries";
import { RescheduleDialog } from "./RescheduleDialog";
import { WhatsAppDialog, type WhatsAppDraft } from "./WhatsAppDialog";

/** Shared state for "send a message about this call" + "reschedule this call". */
export function useCallActions() {
  const { data: settings } = useQuery(settingsQuery);
  const [draft, setDraft] = useState<WhatsAppDraft | null>(null);
  const [moving, setMoving] = useState<CallDTO | null>(null);

  function openMessage(call: CallDTO, kind: "reminder" | "confirm") {
    if (!settings) return;
    setDraft({
      title: kind === "reminder" ? `Morning reminder · ${call.clientName}` : `Call details · ${call.clientName}`,
      kind,
      text: buildMessage(kind, settings, { clientName: call.clientName, type: call.type, start: call.start, link: call.link }),
      clientId: call.clientId,
      clientName: call.clientName,
      phone: call.clientPhone,
      eventId: call.eventId,
    });
  }

  const dialogs = (
    <>
      <WhatsAppDialog draft={draft} onClose={() => setDraft(null)} />
      <RescheduleDialog
        call={moving}
        onClose={() => setMoving(null)}
        onDone={(call, result) => {
          setMoving(null);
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
          });
        }}
      />
    </>
  );

  return { openMessage, reschedule: setMoving, dialogs };
}
