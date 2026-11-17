import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { calendarFetch, getBusy, listEvents, type GEvent } from "./google-calendar.server";
import { loadSettings, requireCoach } from "./coach.server";
import {
  CALL_TYPES,
  TIME_ZONE,
  WEEKLY_RRULE,
  addDaysKey,
  addMinutesIso,
  buildTitle,
  extractMeetingLink,
  istDateKey,
  parseTitle,
  stageAfterBooking,
  toIstIso,
  untilBefore,
  type CallType,
} from "./coach-rules";

export type CallDTO = {
  eventId: string;
  seriesId: string | null;
  type: CallType;
  title: string;
  clientName: string;
  ehrId: string;
  clientId: string | null;
  clientPhone: string | null;
  start: string;
  end: string;
  link: string | null;
  htmlLink: string | null;
  sentKinds: string[];
};

type ClientRow = { id: string; ehr_id: string | null; phone: string | null; full_name: string; stage: string };

function toCall(e: GEvent, clients: ClientRow[]): Omit<CallDTO, "sentKinds"> | null {
  if (!e.start?.dateTime || !e.end?.dateTime) return null;
  const parsed = parseTitle(e.summary);
  const priv = e.extendedProperties?.private ?? {};
  if (!parsed && priv["app"] !== "elevate-desk") return null;
  const type = (parsed?.type ?? (priv["callType"] as CallType | undefined) ?? "weekly") as CallType;
  const client =
    clients.find((c) => priv["clientId"] && c.id === priv["clientId"]) ??
    clients.find((c) => parsed && c.ehr_id && c.ehr_id === parsed.ehrId) ??
    null;
  return {
    eventId: e.id,
    seriesId: e.recurringEventId ?? null,
    type,
    title: e.summary ?? "",
    clientName: parsed?.clientName ?? client?.full_name ?? "Client",
    ehrId: parsed?.ehrId ?? client?.ehr_id ?? "",
    clientId: client?.id ?? null,
    clientPhone: client?.phone ?? null,
    start: new Date(e.start.dateTime).toISOString(),
    end: new Date(e.end.dateTime).toISOString(),
    link: extractMeetingLink(e),
    htmlLink: e.htmlLink ?? null,
  };
}

async function loadClients(supabase: Parameters<typeof requireCoach>[0]["supabase"]) {
  const { data, error } = await supabase.from("clients").select("id, ehr_id, phone, full_name, stage");
  if (error) throw new Error(error.message);
  return (data ?? []) as ClientRow[];
}

export const getCalls = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), days: z.number().int().min(1).max(31) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await requireCoach(context);
    const settings = await loadSettings(context);
    const timeMin = toIstIso(data.fromDate, "00:00");
    const timeMax = toIstIso(addDaysKey(data.fromDate, data.days), "00:00");
    const [events, clients] = await Promise.all([listEvents(timeMin, timeMax), loadClients(context.supabase)]);
    const calls = events.map((e) => toCall(e, clients)).filter((c): c is NonNullable<typeof c> => !!c);

    const ids = calls.map((c) => c.eventId);
    const sent: Record<string, string[]> = {};
    if (ids.length) {
      const { data: logs, error } = await context.supabase
        .from("message_log")
        .select("event_id, kind, created_at")
        .in("event_id", ids);
      if (error) throw new Error(error.message);
      for (const log of logs ?? []) {
        if (!log.event_id) continue;
        // A reminder only counts for the day it was sent.
        const call = calls.find((c) => c.eventId === log.event_id);
        if (log.kind === "reminder" && call && istDateKey(log.created_at) !== istDateKey(call.start)) continue;
        (sent[log.event_id] ??= []).push(log.kind);
      }
    }
    return {
      calls: calls.map((c) => ({
        ...c,
        link: c.link ?? settings.defaultZoomLink,
        sentKinds: sent[c.eventId] ?? [],
      })) as CallDTO[],
    };
  });

export const getDayAvailability = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(d))
  .handler(async ({ data, context }) => {
    await requireCoach(context);
    const settings = await loadSettings(context);
    const timeMin = toIstIso(data.dateKey, "00:00");
    const timeMax = toIstIso(addDaysKey(data.dateKey, 1), "00:00");
    const [busy, events] = await Promise.all([getBusy(timeMin, timeMax), listEvents(timeMin, timeMax, 1)]);
    const dayEvents = events
      .filter((e) => e.start?.dateTime && e.end?.dateTime)
      .map((e) => ({
        id: e.id,
        title: e.summary ?? "(busy)",
        start: new Date(e.start.dateTime!).toISOString(),
        end: new Date(e.end.dateTime!).toISOString(),
      }));
    return { busy, dayEvents, hours: settings.hours };
  });

export const bookCall = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        clientId: z.string().uuid(),
        type: z.enum(["ob", "demo", "weekly"]),
        startIso: z.string().min(16),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await requireCoach(context);
    const settings = await loadSettings(context);
    const { data: client, error } = await context.supabase
      .from("clients")
      .select("id, full_name, ehr_id, phone, stage")
      .eq("id", data.clientId)
      .single();
    if (error || !client) throw new Error("Client not found");
    if (!client.ehr_id) throw new Error("Add this client's EHR ID before booking.");

    const spec = CALL_TYPES[data.type];
    const start = new Date(data.startIso).toISOString();
    const end = addMinutesIso(start, spec.duration);
    const title = buildTitle(data.type, client.full_name, client.ehr_id, settings.coachName);
    const event = await calendarFetch<GEvent>("/calendars/primary/events", {
      method: "POST",
      body: {
        summary: title,
        description: `Booked from Elevate Coach Desk.${settings.defaultZoomLink ? `\nZoom: ${settings.defaultZoomLink}` : ""}`,
        location: settings.defaultZoomLink ?? undefined,
        start: { dateTime: start, timeZone: TIME_ZONE },
        end: { dateTime: end, timeZone: TIME_ZONE },
        recurrence: spec.recurring ? [WEEKLY_RRULE] : undefined,
        extendedProperties: { private: { app: "elevate-desk", clientId: client.id, callType: data.type } },
      },
    });

    const nextStage = stageAfterBooking(data.type);
    const order = ["new", "onboarding_sent", "ob_booked", "demo", "weekly"];
    if (order.indexOf(nextStage) > order.indexOf(client.stage)) {
      await context.supabase.from("clients").update({ stage: nextStage }).eq("id", client.id);
    }

    return {
      eventId: event.id,
      title,
      start,
      end,
      link: extractMeetingLink(event) ?? settings.defaultZoomLink,
      htmlLink: event.htmlLink ?? null,
      recurring: spec.recurring,
    };
  });

export const rescheduleCall = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        eventId: z.string().min(1),
        newStartIso: z.string().min(16),
        scope: z.enum(["one", "following"]),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await requireCoach(context);
    const settings = await loadSettings(context);
    const enc = encodeURIComponent;
    const instance = await calendarFetch<GEvent>(`/calendars/primary/events/${enc(data.eventId)}`);
    if (!instance.start?.dateTime || !instance.end?.dateTime) throw new Error("Only timed calls can be moved.");
    const durationMin = Math.round(
      (new Date(instance.end.dateTime).getTime() - new Date(instance.start.dateTime).getTime()) / 60_000,
    );
    const start = new Date(data.newStartIso).toISOString();
    const end = addMinutesIso(start, durationMin);
    const timing = { start: { dateTime: start, timeZone: TIME_ZONE }, end: { dateTime: end, timeZone: TIME_ZONE } };

    let updated: GEvent;
    if (data.scope === "following" && instance.recurringEventId) {
      const master = await calendarFetch<GEvent>(`/calendars/primary/events/${enc(instance.recurringEventId)}`);
      const originalStart = instance.originalStartTime?.dateTime ?? instance.start.dateTime;
      const isFirst =
        master.start?.dateTime && new Date(master.start.dateTime).getTime() === new Date(originalStart).getTime();
      if (isFirst) {
        updated = await calendarFetch<GEvent>(`/calendars/primary/events/${enc(master.id)}`, {
          method: "PATCH",
          body: timing,
        });
      } else {
        const rrule = (master.recurrence ?? []).find((r) => r.startsWith("RRULE:")) ?? WEEKLY_RRULE;
        const trimmed = rrule
          .split(";")
          .filter((p) => !/^(UNTIL|COUNT)=/.test(p))
          .join(";");
        const otherLines = (master.recurrence ?? []).filter((r) => !r.startsWith("RRULE:"));
        await calendarFetch<GEvent>(`/calendars/primary/events/${enc(master.id)}`, {
          method: "PATCH",
          body: { recurrence: [...otherLines, `${trimmed};UNTIL=${untilBefore(originalStart)}`] },
        });
        const conference = master.conferenceData
          ? (({ createRequest: _c, ...rest }) => rest)(master.conferenceData as Record<string, unknown>)
          : undefined;
        updated = await calendarFetch<GEvent>("/calendars/primary/events", {
          method: "POST",
          query: { conferenceDataVersion: conference ? "1" : undefined },
          body: {
            summary: master.summary,
            description: master.description,
            location: master.location,
            extendedProperties: master.extendedProperties,
            conferenceData: conference,
            recurrence: [WEEKLY_RRULE],
            ...timing,
          },
        });
      }
    } else {
      updated = await calendarFetch<GEvent>(`/calendars/primary/events/${enc(data.eventId)}`, {
        method: "PATCH",
        body: timing,
      });
    }
    return {
      eventId: updated.id,
      start,
      end,
      link: extractMeetingLink(updated) ?? extractMeetingLink(instance) ?? settings.defaultZoomLink,
      htmlLink: updated.htmlLink ?? null,
    };
  });

export const importClientsFromCalendar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireCoach(context);
    const today = istDateKey();
    const events = await listEvents(toIstIso(addDaysKey(today, -120), "00:00"), toIstIso(addDaysKey(today, 30), "00:00"), 10);
    const rank: Record<CallType, number> = { ob: 1, demo: 2, weekly: 3 };
    const found = new Map<string, { name: string; type: CallType }>();
    for (const e of events) {
      const p = parseTitle(e.summary);
      if (!p) continue;
      const prev = found.get(p.ehrId);
      if (!prev || rank[p.type] > rank[prev.type]) found.set(p.ehrId, { name: p.clientName, type: p.type });
    }
    const existing = await loadClients(context.supabase);
    const known = new Set(existing.map((c) => c.ehr_id).filter(Boolean));
    const rows = [...found.entries()]
      .filter(([ehr]) => !known.has(ehr))
      .map(([ehr, v]) => ({
        coach_id: context.userId,
        full_name: v.name,
        ehr_id: ehr,
        stage: stageAfterBooking(v.type),
      }));
    if (rows.length) {
      const { error } = await context.supabase.from("clients").insert(rows);
      if (error) throw new Error(error.message);
    }
    return { created: rows.length, foundInCalendar: found.size };
  });
