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

export type TemplateKey = "onboarding" | "reminder" | "confirm" | "reschedule";

export const DEFAULT_TEMPLATES: Record<TemplateKey, string> = {
  onboarding: `Hi {first_name}, {coach_first_name} this side from ElevateNow !!

Hope you're doing great! 💪

I'd love to connect with you for our first fitness consultation call. During this call, we'll also do a quick fitness assessment to understand your current fitness level, discuss your goals, and identify the best approach for your journey.

Based on the assessment, I'll design a personalised workout plan that fits your lifestyle.

Let me know your preferred time today, and I'll book the slot for you.

Looking forward to helping you get started on your transformation! 🚀`,
  reminder: `Hey good morning hope you are doing great 😃 , we have a call today 💫 pls join at {time}

{link}`,
  confirm: `Hi {first_name}, your {call_name} is booked for {date} at {time} ✅

Join here: {link}

See you there! 💪`,
  reschedule: `Hi {first_name}, your {call_name} has been moved to {date} at {time} 🔄

Join here: {link}

See you then! 💪`,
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
