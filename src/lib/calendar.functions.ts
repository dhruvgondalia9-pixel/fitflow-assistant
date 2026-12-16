import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { calendarFetch, getBusy, listEvents, type GEvent } from "./google-calendar.server";
import { loadSettings, requireCoach } from "./coach.server";
import {
  CALL_TYPES,
  MISSED_COLOR_ID,
  TIME_ZONE,
  WEEKLY_RRULE,
  addDaysKey,
  addMinutesIso,
  buildTitle,
  callStatus,
  extractMeetingLink,
  istDateKey,
  parseTitle,
  parseTextTask,
  matchClientByName,
  nameFromTextTask,
  type TextTaskKind,
  stageAfterBooking,
  toIstIso,
  untilBefore,
  type CallStatus,
  type CallType,
  istMonthRange,
  monthlyCallCounts,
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
  colorId: string | null;
  status: CallStatus;
  sentKinds: string[];
};

/** Anything else on the calendar (meetings, blocks, all-day events). */
export type OtherEventDTO = {
  id: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  link: string | null;
  htmlLink: string | null;
};

/** A "Text - ..." calendar event: a message Dhruv needs to send. */
export type TextTaskDTO = {
  eventId: string;
  kind: TextTaskKind;
  title: string;
  start: string;
  clientId: string | null;
  clientName: string;
  clientPhone: string | null;
  sent: boolean;
};

type ClientRow = { id: string; ehr_id: string | null; phone: string | null; full_name: string; stage: string };

function isCallEvent(e: GEvent) {
  return !!parseTextTask(e.summary) || !!parseTitle(e.summary) || e.extendedProperties?.private?.["app"] === "elevate-desk";
}

function toOther(e: GEvent): OtherEventDTO | null {
  if (e.eventType === "workingLocation" || e.eventType === "birthday") return null;
  if (e.attendees?.some((a) => a.self && a.responseStatus === "declined")) return null;
  const allDay = !e.start?.dateTime;
  const start = e.start?.dateTime ?? (e.start?.date ? toIstIso(e.start.date, "00:00") : null);
  const end = e.end?.dateTime ?? (e.end?.date ? toIstIso(e.end.date, "00:00") : null);
  if (!start || !end) return null;
  return {
    id: e.id,
    title: e.summary || "(busy)",
    start: new Date(start).toISOString(),
    end: new Date(end).toISOString(),
    allDay,
    link: extractMeetingLink(e),
    htmlLink: e.htmlLink ?? null,
  };
}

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
  const start = new Date(e.start.dateTime).toISOString();
  const end = new Date(e.end.dateTime).toISOString();
  return {
    eventId: e.id,
    seriesId: e.recurringEventId ?? null,
    type,
    title: e.summary ?? "",
    clientName: parsed?.clientName ?? client?.full_name ?? "Client",
    ehrId: parsed?.ehrId ?? client?.ehr_id ?? "",
    clientId: client?.id ?? null,
    clientPhone: client?.phone ?? null,
    start,
    end,
    link: extractMeetingLink(e),
    htmlLink: e.htmlLink ?? null,
    colorId: e.colorId ?? null,
    status: callStatus({ start, end, colorId: e.colorId, marked: priv["callStatus"] }),
  };
}

async function loadClients(supabase: Parameters<typeof requireCoach>[0]["supabase"]) {
  const { data, error } = await supabase.from("clients").select("id, ehr_id, phone, full_name, stage");
  if (error) throw new Error(error.message);
  return (data ?? []) as ClientRow[];
}

export const getMonthlyCallCounts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireCoach(context);
    const now = new Date();
    const range = istMonthRange(now);
    const [events, clients] = await Promise.all([
      listEvents(range.from, range.to, 20, true),
      loadClients(context.supabase),
    ]);
    const calls = events.map((event) => toCall(event, clients)).filter((call): call is NonNullable<typeof call> => !!call);
    return { month: range.month, counts: monthlyCallCounts(calls, now) };
  });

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
    const others = events
      .filter((e) => !isCallEvent(e))
      .map(toOther)
      .filter((o): o is OtherEventDTO => !!o);

    const textEvents = events.filter((e) => parseTextTask(e.summary));
    const ids = [...calls.map((c) => c.eventId), ...textEvents.map((e) => e.id)];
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
      others,
      texts: textEvents.flatMap((e): TextTaskDTO[] => {
        const t = parseTextTask(e.summary);
        const startRaw = e.start?.dateTime ?? (e.start?.date ? toIstIso(e.start.date, "00:00") : null);
        if (!t || !startRaw) return [];
        const client = matchClientByName(t.rest, clients);
        return [{
          eventId: e.id,
          kind: t.kind,
          title: e.summary ?? "",
          start: new Date(startRaw).toISOString(),
          clientId: client?.id ?? null,
          clientName: client?.full_name ?? nameFromTextTask(t.rest),
          clientPhone: client?.phone ?? null,
          sent: (sent[e.id] ?? []).length > 0,
        }];
      }),
    };
  });

/** Calls painted banana yellow in the last two weeks — still waiting for a new slot. */
export const getMissedCalls = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireCoach(context);
    const settings = await loadSettings(context);
    const today = istDateKey();
    const [events, clients] = await Promise.all([
      listEvents(toIstIso(addDaysKey(today, -14), "00:00"), new Date().toISOString(), 4),
      loadClients(context.supabase),
    ]);
    const calls = events
      .filter((e) => e.colorId === MISSED_COLOR_ID)
      .map((e) => toCall(e, clients))
      .filter((c): c is NonNullable<typeof c> => !!c)
      .reverse();
    const ids = calls.map((c) => c.eventId);
    const sent: Record<string, string[]> = {};
    if (ids.length) {
      const { data: logs } = await context.supabase.from("message_log").select("event_id, kind").in("event_id", ids);
      for (const log of logs ?? []) if (log.event_id) (sent[log.event_id] ??= []).push(log.kind);
    }
    return {
      calls: calls.map((c) => ({ ...c, link: c.link ?? settings.defaultZoomLink, sentKinds: sent[c.eventId] ?? [] })) as CallDTO[],
    };
  });

/** Mark a call as not done (banana yellow in Google Calendar), done, or clear the mark. */
export const setCallStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ eventId: z.string().min(1).max(300), status: z.enum(["missed", "done", "clear"]) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await requireCoach(context);
    const enc = encodeURIComponent;
    const event = await calendarFetch<GEvent>(`/calendars/primary/events/${enc(data.eventId)}`);
    const priv = event.extendedProperties?.private ?? {};
    const wasMissed = event.colorId === MISSED_COLOR_ID;
    const restoredColor = priv["prevColorId"] || null;

    let body: Record<string, unknown>;
    if (data.status === "missed") {
      body = {
        colorId: MISSED_COLOR_ID,
        extendedProperties: {
          private: { callStatus: "missed", prevColorId: wasMissed ? (priv["prevColorId"] ?? "") : (event.colorId ?? "") },
        },
      };
    } else {
      body = {
        ...(wasMissed ? { colorId: restoredColor } : {}),
        extendedProperties: { private: { callStatus: data.status === "done" ? "done" : "" } },
      };
    }
    const updated = await calendarFetch<GEvent>(`/calendars/primary/events/${enc(data.eventId)}`, {
      method: "PATCH",
      body,
    });

    const clients = await loadClients(context.supabase);
    const call = toCall(updated, clients);
    if (call) {
      const { error } = await context.supabase.from("call_activity").insert({
        event_id: data.eventId,
        client_id: call.clientId,
        call_type: call.type,
        client_name: call.clientName,
        action: data.status === "clear" ? "cleared" : data.status,
        call_start: call.start,
      });
      if (error) console.error("call_activity insert failed", error.message);
    }
    return { eventId: updated.id, colorId: updated.colorId ?? null };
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
      // A "not done" call that gets a new slot is no longer pending: drop the yellow.
      const wasMissed = instance.colorId === MISSED_COLOR_ID;
      const prev = instance.extendedProperties?.private?.["prevColorId"] || null;
      updated = await calendarFetch<GEvent>(`/calendars/primary/events/${enc(data.eventId)}`, {
        method: "PATCH",
        body: wasMissed
          ? { ...timing, colorId: prev, extendedProperties: { private: { callStatus: "" } } }
          : timing,
      });
    }
    const parsed = parseTitle(instance.summary);
    const { error: logError } = await context.supabase.from("call_activity").insert({
      event_id: data.eventId,
      client_id: null,
      call_type: parsed?.type ?? instance.extendedProperties?.private?.["callType"] ?? null,
      client_name: parsed?.clientName ?? null,
      action: "rescheduled",
      call_start: new Date(instance.start.dateTime).toISOString(),
      new_start: start,
    });
    if (logError) console.error("call_activity insert failed", logError.message);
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

export type AttentionSignalDTO = { clientId: string; hasUpcoming: boolean; lastDoneAt: string | null; lastMissedAt: string | null };

/** Per-client calendar signals for the Needs attention list (last 60 days and next 60 days). */
export const getAttentionSignals = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireCoach(context);
    const today = istDateKey();
    const [events, clients] = await Promise.all([
      listEvents(toIstIso(addDaysKey(today, -60), "00:00"), toIstIso(addDaysKey(today, 60), "00:00"), 10),
      loadClients(context.supabase),
    ]);
    const now = Date.now();
    const map = new Map<string, AttentionSignalDTO>();
    for (const e of events) {
      const call = toCall(e, clients);
      if (!call?.clientId) continue;
      const s = map.get(call.clientId) ?? { clientId: call.clientId, hasUpcoming: false, lastDoneAt: null, lastMissedAt: null };
      if (call.status === "missed") {
        if (!s.lastMissedAt || call.start > s.lastMissedAt) s.lastMissedAt = call.start;
      } else if (new Date(call.end).getTime() > now) s.hasUpcoming = true;
      else if (!s.lastDoneAt || call.start > s.lastDoneAt) s.lastDoneAt = call.start;
      map.set(call.clientId, s);
    }
    return { signals: [...map.values()] };
  });
