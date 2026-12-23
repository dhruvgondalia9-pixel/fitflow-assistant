// Pure, client-safe business rules for Dhruv's coaching workflow.
// Times are always India Standard Time (UTC+05:30, no daylight saving).

export const TIME_ZONE = "Asia/Kolkata";
export const IST_OFFSET = "+05:30";
const IST_OFFSET_MIN = 330;

export type CallType = "ob" | "demo" | "weekly";

export const CALL_TYPES: Record<
  CallType,
  { label: string; short: string; friendly: string; duration: number; recurring: boolean }
> = {
  ob: {
    label: "OB Fitness Assessment call",
    short: "Assessment",
    friendly: "fitness assessment call",
    duration: 45,
    recurring: false,
  },
  demo: { label: "Demo call", short: "Demo", friendly: "demo call", duration: 15, recurring: false },
  weekly: {
    label: "Weekly call",
    short: "Weekly",
    friendly: "weekly call",
    duration: 15,
    recurring: true,
  },
};

export const WEEKLY_RRULE = "RRULE:FREQ=WEEKLY";

export type CallOutcome = "video" | "audio" | "missed" | "done" | "clear";

/** Calendar patch shared by outcome controls and the authenticated handler. */
export function callOutcomePatch(outcome: CallOutcome, colorId: string | null, priv: Record<string, string>) {
  const wasMissed = colorId === MISSED_COLOR_ID;
  if (outcome === "missed") return {
    colorId: MISSED_COLOR_ID,
    extendedProperties: { private: { ...priv, callStatus: "missed", prevColorId: wasMissed ? (priv["prevColorId"] ?? "") : (colorId ?? "") } },
  };
  return {
    ...(outcome === "video" ? { colorId: VIDEO_COLOR_ID } : outcome === "audio" ? { colorId: AUDIO_COLOR_ID } : wasMissed ? { colorId: priv["prevColorId"] || null } : {}),
    extendedProperties: { private: { ...priv, callStatus: outcome === "clear" ? "" : "done", prevColorId: "" } },
  };
}

export function matchesMonthlyFilter(total: number, filter: string) {
  return filter === "needs" ? total <= 1 : filter === "progress" ? total === 2 : filter === "met" ? total >= 3 : true;
}

export function morningReminderCalls<T extends { eventId: string; status: CallStatus; sentKinds: string[] }>(calls: T[], opened: string[] = [], skipped: string[] = []) {
  return calls.filter((c) => c.status !== "missed" && !c.sentKinds.includes("reminder") && !opened.includes(c.eventId) && !skipped.includes(c.eventId));
}

export const CLIENT_STAGES = [
  { value: "new", label: "New" },
  { value: "onboarding_sent", label: "Onboarding sent" },
  { value: "ob_booked", label: "Assessment booked" },
  { value: "demo", label: "Demo" },
  { value: "weekly", label: "Weekly" },
  { value: "paused", label: "Paused" },
] as const;

export type ClientStage = (typeof CLIENT_STAGES)[number]["value"];

export function stageLabel(stage: string) {
  return CLIENT_STAGES.find((s) => s.value === stage)?.label ?? stage;
}

/** The call type that naturally comes next for a client in this stage. */
export function nextCallTypeForStage(stage: string): CallType {
  if (stage === "ob_booked") return "demo";
  if (stage === "demo" || stage === "weekly") return "weekly";
  return "ob";
}

/** Stage a client moves to once a call of this type is booked. */
export function stageAfterBooking(type: CallType): ClientStage {
  return type === "ob" ? "ob_booked" : type === "demo" ? "demo" : "weekly";
}

// ---------- Calendar titles ----------

export function buildTitle(type: CallType, clientName: string, ehrId: string, coachName: string) {
  return `${CALL_TYPES[type].label} | ${clientName.trim()}_${ehrId.trim()}_${coachName.trim()} | Elevate Now`;
}

const TITLE_RE =
  /^\s*(OB Fitness Assessment call|Demo call|Weekly call)\s*\|\s*([^_|]+?)\s*_\s*([^_|]+?)\s*_\s*([^|]+?)\s*\|\s*Elevate\s*now\s*$/i;

export function parseTitle(summary: string | null | undefined) {
  if (!summary) return null;
  const m = TITLE_RE.exec(summary);
  if (!m) return null;
  const label = (m[1] ?? "").toLowerCase();
  const type: CallType = label.startsWith("ob") ? "ob" : label.startsWith("demo") ? "demo" : "weekly";
  return { type, clientName: (m[2] ?? "").trim(), ehrId: (m[3] ?? "").trim(), coachName: (m[4] ?? "").trim() };
}

// ---------- Names & phones ----------

export function firstName(fullName: string) {
  const first = fullName.trim().split(/\s+/)[0] ?? "";
  if (!first) return "";
  return first.charAt(0).toUpperCase() + first.slice(1);
}

/** Digits-only international number. 10-digit Indian numbers get the 91 prefix. */
export function normalizePhone(input: string | null | undefined) {
  if (!input) return "";
  let digits = input.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length === 10) digits = `91${digits}`;
  return digits;
}

export function whatsappLink(phone: string | null | undefined, text: string) {
  const digits = normalizePhone(phone);
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

// ---------- Message templates ----------

export type TemplateKey =
  | "onboarding"
  | "reminder"
  | "reminder10"
  | "reminder5"
  | "started"
  | "noshow"
  | "workout"
  | "confirm"
  | "reschedule"
  | "unr_checkin"
  | "unr_consultation"
  | "unr_restart"
  | "unr_support"
  | "checkin"
  | "workout_reminder"
  | "workout_followup";

export const TEMPLATE_KEYS: TemplateKey[] = [
  "onboarding",
  "reminder",
  "reminder10",
  "reminder5",
  "started",
  "noshow",
  "workout",
  "confirm",
  "reschedule",
  "unr_checkin",
  "unr_consultation",
  "unr_restart",
  "unr_support",
  "checkin",
  "workout_reminder",
  "workout_followup",
];

/** Short button labels for each message. */
export const TEMPLATE_LABELS: Record<TemplateKey, string> = {
  onboarding: "Introduction",
  reminder: "Morning reminder",
  reminder10: "10-min reminder",
  reminder5: "5-min reminder",
  started: "Join now",
  noshow: "Didn't join",
  workout: "Workout shared",
  confirm: "Booking details",
  reschedule: "New time",
  unr_checkin: "Gentle check-in",
  unr_consultation: "Consultation follow-up",
  unr_restart: "Fresh start",
  unr_support: "Workout support",
  checkin: "Book-a-call check-in",
  workout_reminder: "Workout reminder",
  workout_followup: "Workout follow-up",
};
export const UNR_TEMPLATES: TemplateKey[] = ["unr_checkin", "unr_consultation", "unr_restart", "unr_support"];

/** Messages that are about one specific call (need a calendar event). */
export const CALL_TEMPLATES: TemplateKey[] = ["reminder", "reminder10", "reminder5", "started", "noshow", "confirm", "reschedule"];
/** Messages that are about the client in general. */
export const CLIENT_TEMPLATES: TemplateKey[] = ["onboarding", "workout", "noshow"];

/** Every message only gets the Zoom link when Dhruv explicitly checks the box. */
export function includesLink(_kind: string, addLinkTicked: boolean) {
  return addLinkTicked;
}

/** Template ready to fill: drops {link} when not wanted, appends it when wanted but missing. */
export function templateWithLink(template: string, include: boolean) {
  if (!include) return toggleLinkInText(template, "{link}", false);
  return template.includes("{link}") ? template : `${template.trimEnd()}\n\n{link}`;
}

/** Add or remove a link in text Dhruv may already have edited. */
export function toggleLinkInText(text: string, link: string, include: boolean) {
  const without = text
    .replace(/https?:\/\/[^\s<>]*zoom\.us\/[^\s<>]*/gi, "")
    .split("\n")
    .map((line) => link ? line.split(link).join("").trimEnd() : line.trimEnd())
    .filter((line) => !/^\s*(?:Join here:|Zoom(?: meeting)? link:|Meeting link:)\s*$/i.test(line))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trimEnd();
  return include && link ? `${without}\n\n${link}` : without;
}

export const DEFAULT_TEMPLATES: Record<TemplateKey, string> = {
  workout_reminder: `Hey {first_name}! 👋 Good morning... ☀️

You have a scheduled workout 🏋️‍♂️ today!! 📅

Please do complete it... 💪

Good day!! 😊✨`,
  workout_followup: `Hey {first_name}! 👋 Hope your day went well... 🌙

Did you complete today's workout 🏋️‍♂️?? 📅

Let me know how it went, or if anything felt difficult... 💪

Keep going!! 😊✨`,
  checkin: `Hey {first_name}, {coach_first_name} here! Hope your week is going great 💪 Just noticed we don't have our weekly call locked in yet. Let me know what time works best for you so we can get your slot booked!`,
  onboarding: `Hi {first_name}, {coach_first_name} this side... Your Fitness Coach, from ElevateNow !!

Hope you're doing great! 💪

I'd love to connect with you for our first fitness consultation call. During this call, we'll also do a quick fitness assessment to understand your current fitness level, discuss your goals, and identify the best approach for your journey.

Based on the assessment, I'll design a personalised workout plan that fits your lifestyle.

Let me know your preferred time today, and I'll book the slot for you.

Looking forward to helping you get started on your transformation! 🚀`,
  reminder: `Hey good morning hope you are doing great 😃 , we have a call today 💫 pls join at {time}

{link}`,
  reminder10: `Hi {first_name}! ⏰ Just a quick reminder — our {call_name} starts in 10 minutes. See you there! 💪

{link}`,
  reminder5: `Hi {first_name}, we're starting in 5 minutes 🙌 See you shortly!

{link}`,
  started: `Hi {first_name}! 👋 I've started the call and I'm waiting for you — you can join now, we're good to go! 🚀

{link}`,
  noshow: `Hey {first_name}, as you didn't join the call, I assume you got busy 😊 No worries at all! Just let me know when we can take the call next and I'll book the slot for you. 💪`,
  workout: `Hi {first_name}! 👋

Your workout plan has been shared with you on the app. 💪

Please go through the plan once before starting, especially the instructions, reps, sets, rest time, and exercise guidelines.

For your first few sessions, focus more on correct form and understanding the movements rather than rushing to complete the workout. If you experience any difficulty, discomfort, or are unsure about an exercise, please let me know.

I'll also be checking in with you regarding your workout experience and progress so we can make adjustments whenever needed.

Stay consistent, follow the plan, and let's work towards your goal step by step! 🔥`,
  confirm: `Hi {first_name}, your {call_name} is booked for {date} at {time} ✅

Join here: {link}

See you there! 💪`,
  reschedule: `Hi {first_name}, your {call_name} has been moved to {date} at {time} 🔄

Join here: {link}

See you then! 💪`,
  unr_checkin: `Hi {first_name},

I hope you're doing well.

I noticed we haven't connected in a while and wanted to check in.

If you've been busy or faced any challenges with your workouts, don't worry. We can always make adjustments and get you back on track.

Reply whenever you're available, and we'll plan the next steps together.`,
  unr_consultation: `Hi {first_name}, just following up on my previous message regarding scheduling our first fitness consultation call.

Please let me know a convenient time today, and I'll be happy to arrange the call accordingly.

Looking forward to connecting with you.`,
  unr_restart: `Hi {first_name}! 👋

Just checking in — a busy week doesn't have to stop your progress. We can start again with a small, manageable step.

Let me know how you're doing and when you'd like to connect. I'm here to help you get back on track. 💪`,
  unr_support: `Hi {first_name},

How have your workouts been going? If anything feels difficult or your routine has changed, we can adjust your plan together.

Send me a quick update whenever you can, even if it's just to say you've been busy. Your progress matters, and I'm here to support you.`,
};

export const TEMPLATE_FIELDS = [
  { key: "first_name", hint: "Client's first name" },
  { key: "coach_first_name", hint: "Your first name" },
  { key: "call_name", hint: "e.g. weekly call" },
  { key: "date", hint: "e.g. Wed, 18 Nov" },
  { key: "time", hint: "e.g. 5:30 PM" },
  { key: "link", hint: "Zoom link from the calendar" },
] as const;

export function fillTemplate(template: string, vars: Record<string, string | null | undefined>) {
  const lines = template.split("\n").filter((line) => !(line.includes("{link}") && !vars["link"]));
  return lines
    .join("\n")
    .replace(/\{(\w+)\}/g, (match, key: string) => (vars[key] ?? match) as string)
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// ---------- IST date helpers ----------

function shiftToIst(date: Date) {
  return new Date(date.getTime() + IST_OFFSET_MIN * 60_000);
}

const pad = (n: number) => String(n).padStart(2, "0");

export function istDateKey(date: Date | string = new Date()) {
  const d = shiftToIst(new Date(date));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function istTimeKey(date: Date | string) {
  const d = shiftToIst(new Date(date));
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

export function istMinutesOfDay(date: Date | string) {
  const d = shiftToIst(new Date(date));
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

export function toIstIso(dateKey: string, time: string) {
  return `${dateKey}T${time.length === 5 ? `${time}:00` : time}${IST_OFFSET}`;
}

export function addMinutesIso(iso: string, minutes: number) {
  return new Date(new Date(iso).getTime() + minutes * 60_000).toISOString();
}

export function addDaysKey(dateKey: string, days: number) {
  const d = new Date(`${dateKey}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function formatTime12(date: Date | string) {
  const d = shiftToIst(new Date(date));
  const h = d.getUTCHours();
  const m = d.getUTCMinutes();
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${pad(m)} ${suffix}`;
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatDateShort(date: Date | string) {
  const d = shiftToIst(new Date(date));
  return `${DAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

export function formatDateKey(dateKey: string) {
  return formatDateShort(toIstIso(dateKey, "12:00"));
}

/** RRULE UNTIL value that ends a weekly series just before the given occurrence. */
export function untilBefore(occurrenceIso: string) {
  const d = new Date(new Date(occurrenceIso).getTime() - 1000);
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

// ---------- Availability ----------

export type WorkingHours = { startHour: number; endHour: number; stretchEndHour: number };
export const DEFAULT_HOURS: WorkingHours = { startHour: 11, endHour: 20, stretchEndHour: 21 };

export type BusyBlock = { start: string; end: string };
export type SlotStatus = "free" | "stretch" | "busy" | "outside";

function overlaps(aStart: number, aEnd: number, b: BusyBlock) {
  return aStart < new Date(b.end).getTime() && aEnd > new Date(b.start).getTime();
}

/**
 * free    — inside normal hours and no clash
 * stretch — no clash, but runs past normal hours (up to the stretch limit)
 * busy    — clashes with something on the calendar
 * outside — before start or after the stretch limit
 */
export function checkSlot(
  startIso: string,
  durationMin: number,
  busy: BusyBlock[],
  hours: WorkingHours = DEFAULT_HOURS,
): SlotStatus {
  const startMin = istMinutesOfDay(startIso);
  const endMin = startMin + durationMin;
  if (startMin < hours.startHour * 60 || endMin > hours.stretchEndHour * 60) return "outside";
  const s = new Date(startIso).getTime();
  const e = s + durationMin * 60_000;
  if (busy.some((b) => overlaps(s, e, b))) return "busy";
  return endMin > hours.endHour * 60 ? "stretch" : "free";
}

export function computeFreeSlots(
  dateKey: string,
  busy: BusyBlock[],
  durationMin: number,
  hours: WorkingHours = DEFAULT_HOURS,
  opts: { now?: Date; stepMin?: number } = {},
) {
  const step = opts.stepMin ?? 15;
  const nowMs = (opts.now ?? new Date()).getTime();
  const slots: { start: string; status: "free" | "stretch" }[] = [];
  for (let m = hours.startHour * 60; m + durationMin <= hours.stretchEndHour * 60; m += step) {
    const start = toIstIso(dateKey, `${pad(Math.floor(m / 60))}:${pad(m % 60)}`);
    if (new Date(start).getTime() <= nowMs) continue;
    const status = checkSlot(start, durationMin, busy, hours);
    if (status === "free" || status === "stretch") slots.push({ start, status });
  }
  return slots;
}

/** Pull a Zoom (or any meeting) link out of a Google Calendar event. */
export function extractMeetingLink(event: {
  conferenceData?: { entryPoints?: { entryPointType?: string; uri?: string }[] };
  location?: string | null;
  description?: string | null;
  hangoutLink?: string | null;
}) {
  const video = event.conferenceData?.entryPoints?.find((p) => p.entryPointType === "video")?.uri;
  if (video) return video;
  const text = `${event.location ?? ""} ${event.description ?? ""}`;
  const zoom = /https?:\/\/[\w.-]*zoom\.us\/[^\s"<>)]+/i.exec(text)?.[0];
  if (zoom) return zoom;
  return event.hangoutLink ?? null;
}


// ---------- Call status (mirrors Dhruv's calendar colours) ----------

/** Google Calendar colour "Banana" — Dhruv paints calls that didn't happen this colour. */
export const MISSED_COLOR_ID = "5";

export const MONTHLY_CALL_GOAL = 3;
export const VIDEO_COLOR_ID = "9";
export const AUDIO_COLOR_ID = "2";

export function istMonthRange(now: Date = new Date()) {
  const month = istDateKey(now).slice(0, 7);
  const first = new Date(`${month}-01T00:00:00Z`);
  first.setUTCMonth(first.getUTCMonth() + 1);
  return { month, from: toIstIso(`${month}-01`, "00:00"), to: toIstIso(first.toISOString().slice(0, 10), "00:00") };
}

export type MonthlyCallCount = { video: number; audio: number; total: number; remaining: number };

/** Count individual ended occurrences, never text tasks, live or yellow calls. */
export function monthlyCallCounts(
  calls: { eventId: string; clientId: string | null; ehrId: string; start: string; end: string; colorId: string | null }[],
  now: Date = new Date(),
  countDefaultVideo = true,
) {
  const { month } = istMonthRange(now);
  const counts: Record<string, MonthlyCallCount> = {};
  const seen = new Set<string>();
  for (const call of calls) {
    const key = call.clientId ?? (call.ehrId ? `ehr:${call.ehrId}` : null);
    const ended = new Date(call.end).getTime();
    if (!key || seen.has(call.eventId) || istDateKey(call.start).slice(0, 7) !== month || !Number.isFinite(ended) || ended > now.getTime()) continue;
    const audio = call.colorId === AUDIO_COLOR_ID;
    const video = call.colorId === VIDEO_COLOR_ID || (countDefaultVideo && !call.colorId);
    if (!audio && !video) continue;
    seen.add(call.eventId);
    const count = counts[key] ?? { video: 0, audio: 0, total: 0, remaining: MONTHLY_CALL_GOAL };
    if (audio) count.audio += 1;
    else count.video += 1;
    count.total += 1;
    count.remaining = Math.max(0, MONTHLY_CALL_GOAL - count.total);
    counts[key] = count;
  }
  return counts;
}

/** Days left in the current IST month, today included. */
export function monthDaysRemaining(now: Date = new Date()) {
  const today = istDateKey(now);
  const last = addDaysKey(istMonthRange(now).to.slice(0, 10), -1);
  return Number(last.slice(8, 10)) - Number(today.slice(8, 10)) + 1;
}

/** Earliest booked (not yellow, not yet ended) call per client later this IST month. */
export function upcomingMonthCalls(
  calls: { clientId: string | null; ehrId: string; start: string; end: string; colorId: string | null }[],
  now: Date = new Date(),
) {
  const { month } = istMonthRange(now);
  const next: Record<string, string> = {};
  for (const call of calls) {
    const key = call.clientId ?? (call.ehrId ? `ehr:${call.ehrId}` : null);
    const ended = new Date(call.end).getTime();
    if (!key || call.colorId === MISSED_COLOR_ID || !Number.isFinite(ended) || ended <= now.getTime() || istDateKey(call.start).slice(0, 7) !== month) continue;
    const prev = next[key];
    if (!prev || new Date(call.start).getTime() < new Date(prev).getTime()) next[key] = new Date(call.start).toISOString();
  }
  return next;
}

export type SprintEntry<T> = { client: T; done: number; bookedFor: string | null };

/** Monthly pacing and the catch-up queue: unbooked clients first (0, then 1, then 2 done), booked ones last. Paused clients are left out. */
export function catchUpSprint<T extends { id: string; full_name: string; stage: string }>(
  clients: T[],
  counts: Record<string, { total: number }>,
  upcoming: Record<string, string>,
) {
  const active = clients.filter((c) => c.stage !== "paused");
  const done = (c: T) => counts[c.id]?.total ?? 0;
  const entries: SprintEntry<T>[] = active.filter((c) => done(c) < MONTHLY_CALL_GOAL)
    .map((client) => ({ client, done: done(client), bookedFor: upcoming[client.id] ?? null }))
    .sort((a, b) => Number(!!a.bookedFor) - Number(!!b.bookedFor) || a.done - b.done || a.client.full_name.localeCompare(b.client.full_name));
  return {
    urgent: active.filter((c) => done(c) === 0).length,
    inProgress: active.filter((c) => done(c) > 0 && done(c) < MONTHLY_CALL_GOAL).length,
    onTrack: active.filter((c) => done(c) >= MONTHLY_CALL_GOAL).length,
    callsNeeded: active.reduce((sum, c) => sum + Math.max(0, MONTHLY_CALL_GOAL - done(c)), 0),
    queue: entries,
  };
}

/** Catch-up nudge text for a client below the monthly goal. */
export function catchUpMessage(clientName: string, done: number, monthName: string) {
  const name = firstName(clientName);
  if (done <= 0) return `Hey ${name}! 👋 Dhruv here from ElevateNow. We haven't had a chance to connect for our fitness call this month yet! Let me know what time works best for you this week so we can lock in your slot and keep your progress going strong 💪`;
  return `Hey ${name}! Quick check-in from Dhruv. We've done ${done} of our 3 calls for ${monthName}, and I want to make sure we get call #${done + 1} booked before the month wraps up! When are you free for a quick 15-min chat?`;
}

export type CallStatus = "upcoming" | "live" | "done" | "missed";

/**
 * missed   — the event is banana yellow in Google Calendar (didn't happen, needs a new slot)
 * done     — ended and not yellow, or marked done in the app
 * live     — happening right now
 * upcoming — later today or in the future
 */
export function callStatus(
  call: { start: string; end: string; colorId?: string | null | undefined; marked?: string | null | undefined },
  now: Date = new Date(),
): CallStatus {
  if (call.colorId === MISSED_COLOR_ID) return "missed";
  const t = now.getTime();
  if (call.marked === "done" || new Date(call.end).getTime() <= t) return "done";
  if (new Date(call.start).getTime() <= t) return "live";
  return "upcoming";
}

/** Time-based focus, independent of calendar ordering or a stale status label. */
export function priorityCalls<T extends { start: string; end: string; status: CallStatus }>(calls: T[], now: Date = new Date()) {
  const remaining = calls.filter((call) => call.status !== "missed" && call.status !== "done" && new Date(call.end).getTime() > now.getTime())
    .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());
  const current = remaining.find((call) => new Date(call.start).getTime() <= now.getTime()) ?? null;
  const future = remaining.filter((call) => new Date(call.start).getTime() > now.getTime());
  return { current, next: future[0] ?? null, following: future[1] ?? null };
}

export function zoomPhoneLink(phone: string | null | undefined) {
  const digits = normalizePhone(phone);
  return /^[1-9]\d{10,14}$/.test(digits) ? `zoomphonecall://+${digits}` : null;
}

export function unrOpenedToday(log: { kind: string; created_at: string }, now: Date = new Date()) {
  return UNR_TEMPLATES.includes(log.kind as TemplateKey) && istDateKey(log.created_at) === istDateKey(now);
}

/** The one-tap message(s) that make sense for a call right now. */
export function suggestedMessages(
  call: { start: string; status: CallStatus },
  now: Date = new Date(),
): TemplateKey[] {
  if (call.status === "missed") return ["noshow"];
  if (call.status === "live") return ["started"];
  if (call.status === "done") return [];
  const minsToStart = (new Date(call.start).getTime() - now.getTime()) / 60_000;
  if (minsToStart <= 20) return ["reminder10", "reminder5"];
  if (istDateKey(call.start) === istDateKey(now)) return ["reminder"];
  return ["confirm"];
}

export type DaySummary = {
  total: number;
  done: number;
  audioDone: number;
  missed: number;
  live: number;
  upcoming: number;
  rescheduled: number;
  byType: Record<CallType, number>;
};

/**
 * Day summary. Calls moved off this day still count as "rescheduled", and calls
 * marked missed that were then moved still count as "missed".
 */
export function summarizeDay(
  calls: { eventId: string; type: CallType; status: CallStatus; colorId?: string | null }[],
  activity: { event_id: string; action: string }[] = [],
): DaySummary {
  const byType: Record<CallType, number> = { ob: 0, demo: 0, weekly: 0 };
  let done = 0;
  let audioDone = 0;
  let live = 0;
  let upcoming = 0;
  const missedIds = new Set<string>();
  for (const c of calls) {
    byType[c.type] += 1;
    if (c.status === "missed") missedIds.add(c.eventId);
    else if (c.status === "done") {
      done += 1;
      if (c.colorId === AUDIO_COLOR_ID) audioDone += 1;
    }
    else if (c.status === "live") live += 1;
    else upcoming += 1;
  }
  const movedAway = new Set<string>();
  for (const a of activity) {
    if (a.action === "rescheduled") movedAway.add(a.event_id);
  }
  for (const a of activity) {
    if (a.action === "missed" && movedAway.has(a.event_id)) missedIds.add(a.event_id);
  }
  return { total: calls.length, done, audioDone, missed: missedIds.size, live, upcoming, rescheduled: movedAway.size, byType };
}

export type DailyCallReport = {
  total: number;
  video: number;
  audio: number;
  onboarding: number;
  demoPitched: number;
};

/** Daily completion report from completed video/audio calls already loaded for the day. */
export function dailyCallReport(
  calls: { type: CallType; status: CallStatus; colorId?: string | null }[],
): DailyCallReport {
  let video = 0;
  let audio = 0;
  let onboarding = 0;
  for (const call of calls) {
    if (call.status !== "done") continue;
    if (call.colorId === AUDIO_COLOR_ID) audio += 1;
    else if (call.colorId === VIDEO_COLOR_ID || !call.colorId) video += 1;
    if (call.type === "ob") onboarding += 1;
  }
  return { total: video + audio, video, audio, onboarding, demoPitched: onboarding };
}

export function dailyCallReportText(report: DailyCallReport) {
  return [
    `Total calls - ${report.total}`,
    `Zoom Video - ${report.video}`,
    `Zoom Audio- ${report.audio}`,
    `Onboarding Calls - ${report.onboarding}`,
    `Demo pitched  - ${report.demoPitched}`,
    "New users assigned-",
    "ADHOC Done -",
    "Transferred users assigned -",
  ].join("\n");
}

// ---------- Needs attention ----------

export type AttentionReason = "no_call" | "missed" | "overdue" | "unr_stalled";
export const OVERDUE_DAYS = 8;
export const UNR_STALE_DAYS = 3;

export type AttentionInput = {
  stage: string;
  isUnresponsive: boolean;
  snoozedUntil: string | null;
  hasUpcoming: boolean;
  lastDoneAt: string | null;
  lastMissedAt: string | null;
  /** Latest message sent or client update, for UNR staleness. */
  lastTouchAt: string | null;
};

export type AttentionFlag = { reason: AttentionReason; label: string };

function daysAgo(iso: string, now: Date) {
  return Math.floor((now.getTime() - new Date(iso).getTime()) / 86_400_000);
}

/** Why an active client needs a follow-up (empty = fine). Paused or snoozed clients are never flagged. */
export function attentionFlags(c: AttentionInput, now: Date = new Date()): AttentionFlag[] {
  if (c.stage === "paused") return [];
  if (c.snoozedUntil && new Date(c.snoozedUntil).getTime() > now.getTime()) return [];
  const flags: AttentionFlag[] = [];
  if (!c.hasUpcoming) {
    flags.push({ reason: "no_call", label: "No call booked" });
    const lastMissedIsLatest = c.lastMissedAt && (!c.lastDoneAt || c.lastMissedAt > c.lastDoneAt);
    if (lastMissedIsLatest) {
      const d = daysAgo(c.lastMissedAt!, now);
      flags.push({ reason: "missed", label: `Missed call ${d === 0 ? "today" : `${d} day${d === 1 ? "" : "s"} ago`}` });
    }
    if (c.lastDoneAt && daysAgo(c.lastDoneAt, now) > OVERDUE_DAYS) {
      flags.push({ reason: "overdue", label: `Last call ${daysAgo(c.lastDoneAt, now)} days ago` });
    }
  }
  if (c.isUnresponsive && (!c.lastTouchAt || daysAgo(c.lastTouchAt, now) >= UNR_STALE_DAYS)) {
    flags.push({ reason: "unr_stalled", label: c.lastTouchAt ? `UNR · no update for ${daysAgo(c.lastTouchAt, now)} days` : "UNR · no update yet" });
  }
  return flags;
}

// ---------- "Text" reminder events ----------

export type TextTaskKind = "workout_reminder" | "workout_followup";

/** Calendar events titled "Text - <client> ..." are messages to send. Follow-up when the title says "follow". */
export function parseTextTask(summary: string | null | undefined): { kind: TextTaskKind; rest: string } | null {
  const m = /^\s*text\b\s*[-:–]?\s*(.*)$/i.exec(summary ?? "");
  if (!m) return null;
  const rest = (m[1] ?? "").trim();
  return { kind: /follow/i.test(rest) ? "workout_followup" : "workout_reminder", rest };
}

/** Client whose full name appears in the title (longest match wins). */
export function matchClientByName<T extends { full_name: string }>(rest: string, clients: T[]): T | null {
  const hay = rest.toLowerCase().replace(/\s+/g, " ");
  let best: T | null = null;
  for (const c of clients) {
    const name = c.full_name.trim().toLowerCase().replace(/\s+/g, " ");
    if (name.length >= 2 && hay.includes(name) && (!best || name.length > best.full_name.trim().length)) best = c;
  }
  return best;
}

/** Name to greet when no client matches: the words before "for", "to", "-". */
export function nameFromTextTask(rest: string) {
  return rest.split(/\s+(?:-|–|for|to)\s+/i)[0]?.trim() || "there";
}

export const MESSAGE_TONES = ["friendly", "professional", "short", "motivating"] as const;
export type MessageTone = typeof MESSAGE_TONES[number];
export const TONE_LABELS: Record<MessageTone, string> = {
  friendly: "😊 Friendly", professional: "👔 Professional", short: "⚡ Short & Crisp", motivating: "💪 Motivating",
};
export const MESSAGE_VARIATION_COUNT = 4;

/** Preserve the full factual body, including saved coach overrides; only vary phrasing. */
export function messageVariation(source: string, kind: string, clientName: string, tone: MessageTone = "friendly", index = 0) {
  const n = ((index % MESSAGE_VARIATION_COUNT) + MESSAGE_VARIATION_COUNT) % MESSAGE_VARIATION_COUNT;
  let body = toggleLinkInText(source, "{link}", false).trim();
  const name = firstName(clientName);
  // Remove only a greeting, never the following factual sentence.
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  body = body.replace(new RegExp(`^(?:Hi|Hey|Hello|Dear)\\s+\\*?${escaped}\\*?[,!]?\\s*(?:👋\\s*)?`, "i"), "");
  body = body.replace(/^Hey good morning\s*/i, "Good morning! ");
  const swaps: [string, string[]][] = [
    ["we have a call today", ["we have a call today", "our call is scheduled for today", "we have our call planned today", "we are connecting for our call today"]],
    ["pls join at", ["pls join at", "please be ready at", "please join us at", "please connect at"]],
    ["I've started the call and I'm waiting for you", ["I've started the call and I'm waiting for you", "The call has started and I'm ready for you", "I'm on the call now and waiting for you", "Our call is live and I'm ready to connect"]],
    ["has been moved to", ["has been moved to", "has been moved — the new date is", "has been moved and is now on", "has been moved; we will connect on"]],
    ["your workout plan has been shared with you on the app", ["your workout plan has been shared with you on the app", "your workout plan is now available on the app", "you can now find your workout plan on the app", "I've shared your workout plan with you on the app"]],
    ["I noticed we haven't connected in a while and wanted to check in", ["I noticed we haven't connected in a while and wanted to check in", "It's been a little while since we connected, so I'm checking in", "I wanted to check in as we haven't connected recently", "We haven't connected for a while, and I'd like to hear how you're doing"]],
    ["Just a quick reminder", ["Just a quick reminder", "A quick heads-up", "A friendly reminder", "A little reminder"]],
    ["Please let me know", ["Please let me know", "Do let me know", "Please share", "Could you let me know"]],
    ["Let me know", ["Let me know", "Do let me know", "Please tell me", "Send me an update on"]],
    ["Hope you're doing great", ["Hope you're doing great", "Hope you're having a good day", "Hope all is well", "Hope your day is going well"]],
    ["See you there", ["See you there", "Looking forward to connecting", "See you on the call", "Looking forward to our call"]],
    ["No worries at all", ["No worries at all", "That's absolutely fine", "No problem", "That's okay"]],
    ["Please do complete it", ["Please do complete it", "Please make time to complete it", "Please complete your session", "Please follow through with it"]],
    ["Did you complete today's workout", ["Did you complete today's workout", "How did today's workout go", "Were you able to finish today's workout", "How was your workout today"]],
  ];
  for (const [from, options] of swaps) body = body.split(from).join(options[n] ?? from);
  const greetings: Record<MessageTone, string[]> = {
    friendly: [`Hey ${name}! 👋`, `Hi ${name}! 😊`, `Hello ${name}!`, `Hey ${name}, hope you're well!`],
    professional: [`Hello ${name},`, `Dear ${name},`, `Good day ${name},`, `Hi ${name},`],
    short: [`${name} —`, `Hi ${name}:`, `${name},`, `Hey ${name}:`],
    motivating: [`Hi ${name}! 💪`, `Let's keep going, ${name}!`, `Hey ${name}! 🔥`, `You've got this, ${name}!`],
  };
  if (tone === "professional" || tone === "short") {
    body = body.replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, "").replace(/!{2,}/g, "!")
      .replace(/\bpls\b/gi, "please").replace(/\bwe're\b/gi, "we are").replace(/\bI'll\b/g, "I will")
      .replace(/\bI've\b/g, "I have").replace(/\byou're\b/gi, "you are").replace(/[ \t]{2,}/g, " ");
  }
  if (tone === "short") body = body.replace(/Just a quick reminder\s*[—-]?\s*/i, "Reminder: ").replace(/\n{2,}/g, "\n");
  return `${greetings[tone][n]}\n\n${body.trim()}`;
}

/** Tokens restored locally after AI; names, numbers, dates, URLs and placeholders stay exact. */
export function protectMessageFacts(text: string, clientName: string) {
  const name = firstName(clientName);
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`\\b(?:today|tomorrow|weekly call|demo call|fitness assessment|fitness consultation|has been moved|is booked|scheduled workout|started the call)\\b|https?:\\/\\/[^\\s]+|\\{[^}]+\\}|\\b${escaped}\\b|\\b(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)(?:day)?\\b|\\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\\b|\\b\\d+(?::\\d+)?(?:\\s*(?:AM|PM))?\\b`, "gi");
  const facts: string[] = [];
  const masked = text.replace(pattern, (fact) => { facts.push(fact); return `[[FACT_${facts.length - 1}]]`; });
  return { masked, facts };
}

export function restoreMessageFacts(rewrite: string, facts: string[]) {
  for (let i = 0; i < facts.length; i++) {
    if (rewrite.split(`[[FACT_${i}]]`).length !== 2) throw new Error("The rewrite changed a protected detail. Your original draft is safe.");
  }
  const stripped = rewrite.replace(/\[\[FACT_\d+\]\]/g, "");
  if (/\d|https?:|\{[^}]+\}|working hours|office hours|availability window/i.test(stripped)) throw new Error("The rewrite added an unverified detail. Your original draft is safe.");
  return rewrite.replace(/\[\[FACT_(\d+)\]\]/g, (_, i: string) => {
    const fact = facts[Number(i)];
    if (fact === undefined) throw new Error("The rewrite changed a protected detail.");
    return fact;
  }).trim();
}
