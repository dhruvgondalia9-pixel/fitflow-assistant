import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getBusy } from "./google-calendar.server";
import { loadSettings, requireCoach } from "./coach.server";
import { extractMeetingRequest } from "./ai/extract.server";
import {
  CALL_TYPES,
  addDaysKey,
  checkSlot,
  computeFreeSlots,
  firstName,
  formatDateKey,
  formatDateShort,
  formatTime12,
  istDateKey,
  istMinutesOfDay,
  nextCallTypeForStage,
  toIstIso,
  type CallType,
  type SlotStatus,
} from "./coach-rules";

export type AnalyzedRequest = {
  note: string;
  dateKey: string | null;
  startIso: string | null;
  window: { start: string; end: string } | null;
  status: SlotStatus | null;
  alternatives: { start: string; status: "free" | "stretch" }[];
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

export const analyzeClientMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ message: z.string().min(2).max(4000), clientId: z.string().uuid().nullable() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await requireCoach(context);
    const settings = await loadSettings(context);
    let client: { id: string; full_name: string; stage: string; phone: string | null } | null = null;
    if (data.clientId) {
      const { data: row } = await context.supabase
        .from("clients")
        .select("id, full_name, stage, phone")
        .eq("id", data.clientId)
        .maybeSingle();
      client = row ?? null;
    }

    const todayKey = istDateKey();
    const hint = Array.from({ length: 8 }, (_, i) => {
      const k = addDaysKey(todayKey, i);
      return `${formatDateKey(k)} = ${k}`;
    }).join("; ");

    const extraction = await extractMeetingRequest({
      message: data.message,
      clientName: client?.full_name ?? null,
      todayKey: `${todayKey} (${formatDateKey(todayKey)})`,
      calendarHint: hint,
    });

    const callType: CallType =
      extraction.call_type_hint !== "unknown"
        ? extraction.call_type_hint
        : client
          ? nextCallTypeForStage(client.stage)
          : "ob";
    const duration = CALL_TYPES[callType].duration;

    const reqs = extraction.requests.filter((r) => r.date && DATE_RE.test(r.date)).slice(0, 4);
    const dates = [...new Set(reqs.map((r) => r.date!))].sort();
    const busy = dates.length
      ? await getBusy(toIstIso(dates[0]!, "00:00"), toIstIso(addDaysKey(dates[dates.length - 1]!, 1), "00:00"))
      : [];

    const requests: AnalyzedRequest[] = reqs.map((r) => {
      const dateKey = r.date!;
      const free = computeFreeSlots(dateKey, busy, duration, settings.hours);
      if (r.time && TIME_RE.test(r.time)) {
        const startIso = toIstIso(dateKey, r.time);
        const status = checkSlot(startIso, duration, busy, settings.hours);
        const target = istMinutesOfDay(startIso);
        const alternatives =
          status === "free"
            ? []
            : [...free]
                .sort((a, b) => Math.abs(istMinutesOfDay(a.start) - target) - Math.abs(istMinutesOfDay(b.start) - target))
                .slice(0, 3)
                .sort((a, b) => a.start.localeCompare(b.start));
        return { note: r.note, dateKey, startIso, window: null, status, alternatives };
      }
      const ws = r.window_start && TIME_RE.test(r.window_start) ? r.window_start : null;
      const we = r.window_end && TIME_RE.test(r.window_end) ? r.window_end : null;
      const inWindow = free.filter((s) => {
        const m = istMinutesOfDay(s.start);
        const lo = ws ? Number(ws.slice(0, 2)) * 60 + Number(ws.slice(3)) : 0;
        const hi = we ? Number(we.slice(0, 2)) * 60 + Number(we.slice(3)) : 24 * 60;
        return m >= lo && m + duration <= hi;
      });
      // Spread suggestions out: every other slot, up to 4.
      const picks = (inWindow.length ? inWindow : free).filter((_, i) => i % 2 === 0).slice(0, 4);
      return {
        note: r.note,
        dateKey,
        startIso: null,
        window: ws || we ? { start: ws ?? "", end: we ?? "" } : null,
        status: null,
        alternatives: picks,
      };
    });

    const fname = client ? firstName(client.full_name) : "";
    const hi = fname ? `Hi ${fname}` : "Hi";
    let draftReply = `${hi}, which day and time would suit you best for our ${CALL_TYPES[callType].friendly}?`;
    const first = requests[0];
    if (first?.startIso && (first.status === "free" || first.status === "stretch")) {
      draftReply = `Sure${fname ? ` ${fname}` : ""}! ${formatTime12(first.startIso)} on ${formatDateShort(first.startIso)} works for me 👍 I'll book it and share the link shortly.`;
    } else if (first?.startIso && first.alternatives.length) {
      const alts = first.alternatives.map((a) => formatTime12(a.start));
      draftReply = `${hi}, ${formatTime12(first.startIso)} on ${formatDateShort(first.startIso)} is already booked on my side. Could you do ${joinOr(alts)} instead?`;
    } else if (first && first.alternatives.length) {
      const alts = first.alternatives.map((a) => formatTime12(a.start));
      draftReply = `${hi}, on ${formatDateShort(first.alternatives[0]!.start)} I can do ${joinOr(alts)}. Which one works for you?`;
    } else if (first) {
      draftReply = `${hi}, I'm fully booked on ${formatDateKey(first.dateKey!)}. Could we look at another day?`;
    }
    if (extraction.intent === "cancel") {
      draftReply = `${hi}, no problem! Let me know when you'd like to reschedule and I'll book a new slot for you.`;
    }

    return {
      summary: extraction.summary,
      intent: extraction.intent,
      callType,
      client,
      requests,
      draftReply,
    };
  });

function joinOr(items: string[]) {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} or ${items[items.length - 1]}`;
}
