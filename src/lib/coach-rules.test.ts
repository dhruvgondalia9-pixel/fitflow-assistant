import { describe, expect, it } from "vitest";
import {
  CALL_TYPES,
  DEFAULT_TEMPLATES,
  TEMPLATE_KEYS,
  buildTitle,
  MISSED_COLOR_ID,
  callStatus,
  checkSlot,
  includesLink,
  templateWithLink,
  toggleLinkInText,
  suggestedMessages,
  summarizeDay,
  computeFreeSlots,
  fillTemplate,
  normalizePhone,
  parseTitle,
  toIstIso,
  priorityCalls,
  zoomPhoneLink,
  unrOpenedToday,
  monthlyCallCounts,
  istMonthRange,
  dailyCallReport,
  dailyCallReportText,
} from "./coach-rules";
import { buildMessage } from "./messages";
import { mapSettings } from "./settings-shape";

describe("monthly three-call coverage", () => {
  const now = new Date("2026-12-16T14:00:00+05:30");
  const call = (eventId: string, colorId: string | null, start = "2026-12-05T12:00:00+05:30", end = "2026-12-05T12:15:00+05:30") => ({ eventId, colorId, start, end, clientId: "client", ehrId: "12345" });
  it("counts completed blue video and sage audio together toward three", () => {
    expect(monthlyCallCounts([call("video", "9"), call("audio", "2")], now)["client"]).toEqual({ video: 1, audio: 1, total: 2, remaining: 1 });
  });
  it("excludes yellow, other colours, current and future calls", () => {
    expect(monthlyCallCounts([call("yellow", "5"), call("red", "11"), call("live", "9", "2026-12-16T13:55:00+05:30", "2026-12-16T14:10:00+05:30"), call("future", "2", "2026-12-17T12:00:00+05:30", "2026-12-17T12:15:00+05:30")], now)).toEqual({});
  });
  it("uses the start's IST calendar month and resets at the month boundary", () => {
    const boundary = call("december", "9", "2026-11-30T18:30:00Z", "2026-11-30T18:45:00Z");
    const november = call("november", "9", "2026-11-30T18:00:00Z", "2026-11-30T18:15:00Z");
    expect(monthlyCallCounts([boundary, november], now)["client"]?.total).toBe(1);
    expect(monthlyCallCounts([boundary], new Date("2027-01-01T00:00:00+05:30"))).toEqual({});
    expect(istMonthRange(now)).toEqual({ month: "2026-12", from: "2026-12-01T00:00:00+05:30", to: "2027-01-01T00:00:00+05:30" });
  });
  it("counts each occurrence once, shows actual totals beyond three and separates clients", () => {
    const first = call("1", "9");
    expect(monthlyCallCounts([first, first, call("2", "2"), call("3", "9"), call("4", "2"), { ...call("5", "9"), clientId: "other" }], now)).toEqual({ client: { video: 2, audio: 2, total: 4, remaining: 0 }, other: { video: 1, audio: 0, total: 1, remaining: 2 } });
  });
  it("counts default-colour video calls unless explicitly disabled", () => {
    expect(monthlyCallCounts([call("default", null)], now)["client"]?.video).toBe(1);
    expect(monthlyCallCounts([call("default", null)], now, false)).toEqual({});
  });
  it("can match by EHR when the client is not imported and rejects invalid end times", () => {
    expect(monthlyCallCounts([{ ...call("ehr", "9"), clientId: null }, call("invalid", "9", undefined, "invalid")], now)["ehr:12345"]?.total).toBe(1);
  });
});

describe("current and next call", () => {
  const now = new Date("2026-12-04T12:02:00+05:30");
  const call = (start: string, end: string, status: "upcoming" | "live" | "done" | "missed" = "upcoming") => ({ start: toIstIso("2026-12-04", start), end: toIstIso("2026-12-04", end), status });
  it("finds the current and next planned call even when unsorted", () => {
    const current = call("12:00", "12:15");
    const next = call("12:30", "12:45");
    expect(priorityCalls([next, call("13:00", "13:15"), current, call("11:00", "11:15")], now)).toEqual({ current, next, following: call("13:00", "13:15") });
  });
  it("skips yellow and completed calls and treats end time as exclusive", () => {
    const next = call("12:30", "12:45");
    expect(priorityCalls([call("12:00", "12:15", "missed"), call("12:00", "12:30", "done"), call("11:45", "12:02"), next], now)).toEqual({ current: null, next, following: null });
  });
});
it("fills Zoom Phone with the client's international number", () => {
  expect(zoomPhoneLink("9265883480")).toBe("zoomphonecall://+919265883480");
  expect(zoomPhoneLink(null)).toBeNull();
  expect(zoomPhoneLink("123")).toBeNull();
});
it("resets UNR daily follow-up tracking at midnight IST", () => {
  const log = { kind: "unr_checkin", created_at: "2026-12-03T18:29:00Z" };
  expect(unrOpenedToday(log, new Date("2026-12-03T18:29:59Z"))).toBe(true);
  expect(unrOpenedToday(log, new Date("2026-12-03T18:30:00Z"))).toBe(false);
  expect(unrOpenedToday({ ...log, kind: "reminder" }, new Date(log.created_at))).toBe(false);
});

describe("calendar titles", () => {
  it("builds the onboarding title in the agreed format", () => {
    expect(buildTitle("ob", "Akash Rathod", "652956", "Dhruv Gondalia")).toBe(
      "OB Fitness Assessment call | Akash Rathod_652956_Dhruv Gondalia | Elevate Now",
    );
  });
  it("builds demo and weekly titles", () => {
    expect(buildTitle("demo", "Mithu Das", "653065", "Dhruv Gondalia")).toBe(
      "Demo call | Mithu Das_653065_Dhruv Gondalia | Elevate Now",
    );
    expect(buildTitle("weekly", "Samina", "650005", "Dhruv Gondalia")).toBe(
      "Weekly call | Samina_650005_Dhruv Gondalia | Elevate Now",
    );
  });
  it("reads existing calendar titles, including lowercase 'Elevate now'", () => {
    expect(parseTitle(" Weekly call | Harshit Porwal_648776_Dhruv Gondalia | Elevate now")).toEqual({
      type: "weekly",
      clientName: "Harshit Porwal",
      ehrId: "648776",
      coachName: "Dhruv Gondalia",
    });
    expect(parseTitle("Daily Alignment - My Team ")).toBeNull();
  });
});

describe("call lengths", () => {
  it("assessment is 45 min, demo and weekly are 15 min, only weekly repeats", () => {
    expect(CALL_TYPES.ob.duration).toBe(45);
    expect(CALL_TYPES.demo.duration).toBe(15);
    expect(CALL_TYPES.weekly.duration).toBe(15);
    expect(CALL_TYPES.weekly.recurring).toBe(true);
    expect(CALL_TYPES.ob.recurring).toBe(false);
    expect(CALL_TYPES.demo.recurring).toBe(false);
  });
});

describe("messages", () => {
  it("onboarding message never mentions working hours", () => {
    const text = fillTemplate(DEFAULT_TEMPLATES.onboarding, { first_name: "Riya", coach_first_name: "Dhruv" });
    expect(text.startsWith("Hi Riya, Dhruv this side")).toBe(true);
    expect(text).not.toMatch(/11\s*(am)?|8\s*pm|9\s*pm|working hours/i);
  });
  it("morning reminder includes the call time and Zoom link", () => {
    const text = fillTemplate(DEFAULT_TEMPLATES.reminder, { time: "5:30 PM", link: "https://zoom.us/j/1" });
    expect(text).toBe(
      "Hey good morning hope you are doing great 😃 , we have a call today 💫 pls join at 5:30 PM\n\nhttps://zoom.us/j/1",
    );
  });
  it("drops the link line when there is no link yet", () => {
    const text = fillTemplate(DEFAULT_TEMPLATES.confirm, {
      first_name: "Riya",
      call_name: "demo call",
      date: "Wed, 18 Nov",
      time: "5:30 PM",
      link: "",
    });
    expect(text).not.toContain("Join here");
  });
});

describe("availability", () => {
  const day = "2026-11-18";
  const past = new Date("2026-11-01T00:00:00Z");
  it("normal hours are 11 AM to 8 PM, stretch until 9 PM", () => {
    expect(checkSlot(toIstIso(day, "10:45"), 15, [])).toBe("outside");
    expect(checkSlot(toIstIso(day, "11:00"), 45, [])).toBe("free");
    expect(checkSlot(toIstIso(day, "19:45"), 15, [])).toBe("free");
    expect(checkSlot(toIstIso(day, "20:00"), 15, [])).toBe("stretch");
    expect(checkSlot(toIstIso(day, "20:45"), 15, [])).toBe("stretch");
    expect(checkSlot(toIstIso(day, "20:30"), 45, [])).toBe("outside");
  });
  it("marks clashes with calendar events as busy", () => {
    const busy = [{ start: toIstIso(day, "17:00"), end: toIstIso(day, "17:15") }];
    expect(checkSlot(toIstIso(day, "16:30"), 45, busy)).toBe("busy");
    expect(checkSlot(toIstIso(day, "17:15"), 15, busy)).toBe("free");
  });
  it("suggests only open slots inside the allowed hours", () => {
    const slots = computeFreeSlots(day, [], 45, undefined, { now: past });
    expect(slots[0]?.start).toBe(toIstIso(day, "11:00"));
    expect(slots.at(-1)?.start).toBe(toIstIso(day, "20:15"));
  });
});

describe("phone numbers", () => {
  it("adds the India code to 10-digit numbers", () => {
    expect(normalizePhone("92658 83480")).toBe("919265883480");
    expect(normalizePhone("+91 92658-83480")).toBe("919265883480");
    expect(normalizePhone("09265883480")).toBe("919265883480");
  });
});

describe("new messages", () => {
  it("introduction message uses Dhruv's new opening line", () => {
    const text = fillTemplate(DEFAULT_TEMPLATES.onboarding, { first_name: "Riya", coach_first_name: "Dhruv" });
    expect(text.startsWith("Hi Riya, Dhruv this side... Your Fitness Coach, from ElevateNow !!")).toBe(true);
  });
  it("10-min, 5-min and join-now messages carry the client's name and the link", () => {
    for (const key of ["reminder10", "reminder5", "started"] as const) {
      const text = fillTemplate(DEFAULT_TEMPLATES[key], { first_name: "Riya", call_name: "weekly call", link: "https://zoom.us/j/1" });
      expect(text).toContain("Riya");
      expect(text).toContain("https://zoom.us/j/1");
    }
    expect(fillTemplate(DEFAULT_TEMPLATES.reminder10, { first_name: "Riya", call_name: "weekly call" })).toContain("10 minutes");
    expect(fillTemplate(DEFAULT_TEMPLATES.reminder5, { first_name: "Riya" })).toContain("5 minutes");
  });
  it("didn't-join message assumes the client was busy and asks for the next time", () => {
    const text = fillTemplate(DEFAULT_TEMPLATES.noshow, { first_name: "Riya" });
    expect(text.startsWith("Hey Riya, as you didn't join the call")).toBe(true);
    expect(text).toMatch(/let me know when/i);
  });
  it("workout message starts with the client's name", () => {
    expect(fillTemplate(DEFAULT_TEMPLATES.workout, { first_name: "Riya" }).startsWith("Hi Riya! 👋")).toBe(true);
  });
  it("no message mentions working hours", () => {
    for (const t of Object.values(DEFAULT_TEMPLATES)) expect(t).not.toMatch(/11\s*am|8\s*pm|9\s*pm|working hours/i);
  });
});

describe("call status from calendar colour", () => {
  const now = new Date("2026-11-19T12:00:00+05:30");
  const call = (start: string, end: string, colorId?: string) => ({
    start: `2026-11-19T${start}:00+05:30`,
    end: `2026-11-19T${end}:00+05:30`,
    colorId,
  });
  it("banana yellow (colour 5) means the call didn't happen", () => {
    expect(MISSED_COLOR_ID).toBe("5");
    expect(callStatus(call("10:00", "10:15", "5"), now)).toBe("missed");
    expect(callStatus(call("15:00", "15:15", "5"), now)).toBe("missed");
  });
  it("other calls are done, live or upcoming by time", () => {
    expect(callStatus(call("10:00", "10:15"), now)).toBe("done");
    expect(callStatus(call("10:00", "10:15", "9"), now)).toBe("done");
    expect(callStatus(call("11:50", "12:05"), now)).toBe("live");
    expect(callStatus(call("15:00", "15:15"), now)).toBe("upcoming");
  });
  it("suggests 10/5-min reminders close to the call and the join-now / didn't-join messages after", () => {
    expect(suggestedMessages({ start: "2026-11-19T12:10:00+05:30", status: "upcoming" }, now)).toEqual(["reminder10", "reminder5"]);
    expect(suggestedMessages({ start: "2026-11-19T17:00:00+05:30", status: "upcoming" }, now)).toEqual(["reminder"]);
    expect(suggestedMessages({ start: "2026-11-19T11:55:00+05:30", status: "live" }, now)).toEqual(["started"]);
    expect(suggestedMessages({ start: "2026-11-19T10:00:00+05:30", status: "missed" }, now)).toEqual(["noshow"]);
  });
});

describe("day summary", () => {
  it("counts only completed sage calls as audio, while keeping them in total done", () => {
    const s = summarizeDay([
      { eventId: "audio", type: "weekly", status: "done", colorId: "2" },
      { eventId: "video", type: "weekly", status: "done", colorId: "9" },
      { eventId: "default", type: "ob", status: "done", colorId: null },
      { eventId: "future-audio", type: "weekly", status: "upcoming", colorId: "2" },
      { eventId: "live-audio", type: "weekly", status: "live", colorId: "2" },
      { eventId: "missed", type: "demo", status: "missed", colorId: "5" },
    ]);
    expect(s.audioDone).toBe(1);
    expect(s.done).toBe(3);
    expect(summarizeDay([]).audioDone).toBe(0);
  });
  it("counts done, missed, upcoming and each call type", () => {
    const s = summarizeDay([
      { eventId: "a", type: "ob", status: "done" },
      { eventId: "b", type: "weekly", status: "missed" },
      { eventId: "c", type: "weekly", status: "upcoming" },
      { eventId: "d", type: "demo", status: "live" },
    ]);
    expect(s).toMatchObject({ total: 4, done: 1, missed: 1, upcoming: 1, live: 1, rescheduled: 0 });
    expect(s.byType).toEqual({ ob: 1, demo: 1, weekly: 2 });
  });
  it("a missed call that was moved to another day still counts as missed and rescheduled", () => {
    const s = summarizeDay([{ eventId: "a", type: "ob", status: "done" }], [
      { event_id: "x", action: "missed" },
      { event_id: "x", action: "rescheduled" },
    ]);
    expect(s.missed).toBe(1);
    expect(s.rescheduled).toBe(1);
  });
});

describe("daily call report", () => {
  it("counts completed blue/default video, sage audio and onboarding calls only", () => {
    const report = dailyCallReport([
      { type: "weekly", status: "done", colorId: "9" },
      { type: "ob", status: "done", colorId: null },
      { type: "weekly", status: "done", colorId: "2" },
      { type: "demo", status: "done", colorId: "11" },
      { type: "ob", status: "missed", colorId: "5" },
      { type: "ob", status: "upcoming", colorId: "9" },
      { type: "weekly", status: "live", colorId: "2" },
    ]);
    expect(report).toEqual({ total: 3, video: 2, audio: 1, onboarding: 1, demoPitched: 1 });
  });

  it("uses the exact report labels, mirrors onboarding into demo pitched and leaves manual fields empty", () => {
    expect(dailyCallReportText({ total: 12, video: 9, audio: 3, onboarding: 2, demoPitched: 2 })).toBe([
      "Total calls - 12",
      "Zoom Video - 9",
      "Zoom Audio- 3",
      "Onboarding Calls - 2",
      "Demo pitched  - 2",
      "New users assigned-",
      "ADHOC Done -",
      "Transferred users assigned -",
    ].join("\n"));
  });
});

describe("Zoom link in messages", () => {
  it.each(TEMPLATE_KEYS)("only includes the Zoom link in %s when checked", (kind) => {
    const link = "https://zoom.us/j/1";
    const settings = mapSettings(null);
    expect(includesLink(kind, false)).toBe(false);
    expect(includesLink(kind, true)).toBe(true);
    expect(buildMessage(kind, settings, { clientName: "Riya", type: "ob", link })).not.toContain(link);
    expect(buildMessage(kind, settings, { clientName: "Riya", type: "demo", link, addLink: false })).not.toContain(link);
    expect(buildMessage(kind, settings, { clientName: "Riya", type: "weekly", link, addLink: true })).toContain(link);
  });
  it("removes directly pasted Zoom links from messages when unchecked", () => {
    expect(toggleLinkInText("See you! https://zoom.us/j/123?pwd=abc", "", false)).toBe("See you!");
    expect(toggleLinkInText("Hello\nJoin here: https://zoom.us/j/123\nSee you soon", "https://zoom.us/j/123", false)).toBe("Hello\nSee you soon");
  });
  it("is left out of non-call messages unless 'Add Zoom link' is ticked", () => {
    for (const k of ["workout", "onboarding"]) {
      expect(includesLink(k, false)).toBe(false);
      expect(includesLink(k, true)).toBe(true);
    }
    const off = fillTemplate(templateWithLink(DEFAULT_TEMPLATES.reminder10, false), { first_name: "Riya", call_name: "weekly call", link: "" });
    expect(off).not.toContain("zoom");
  });
  it("adds the link to a message that has no link line when ticked", () => {
    const t = fillTemplate(templateWithLink(DEFAULT_TEMPLATES.noshow, true), { first_name: "Riya", link: "https://zoom.us/j/1" });
    expect(t.endsWith("https://zoom.us/j/1")).toBe(true);
  });
  it("toggles the link in edited text without losing the edits", () => {
    const link = "https://zoom.us/j/1";
    const on = toggleLinkInText("Hi Riya, see you soon!", link, true);
    expect(on).toBe(`Hi Riya, see you soon!\n\n${link}`);
    expect(toggleLinkInText(on, link, false)).toBe("Hi Riya, see you soon!");
  });
});

import { attentionFlags } from "./coach-rules";
describe("needs attention", () => {
  const now = new Date("2026-12-10T06:00:00Z");
  const base: Record<string, unknown> = { stage: "weekly", isUnresponsive: false, snoozedUntil: null, hasUpcoming: false, lastDoneAt: null, lastMissedAt: null, lastTouchAt: null };
  const reasons = (o: Record<string, unknown>) => attentionFlags({ ...base, ...o } as never, now).map((f) => f.reason);
  it("flags a client with no future call", () => expect(reasons({})).toEqual(["no_call"]));
  it("ignores clients with an upcoming call", () => expect(reasons({ hasUpcoming: true })).toEqual([]));
  it("flags a missed call that was not rescheduled", () =>
    expect(reasons({ lastMissedAt: "2026-12-07T06:00:00Z", lastDoneAt: "2026-12-01T06:00:00Z" })).toContain("missed"));
  it("does not flag missed when a later call was done", () =>
    expect(reasons({ lastMissedAt: "2026-12-01T06:00:00Z", lastDoneAt: "2026-12-07T06:00:00Z" })).not.toContain("missed"));
  it("flags overdue only after more than 8 days", () => {
    expect(reasons({ lastDoneAt: "2026-12-01T06:00:00Z" })).toContain("overdue");
    expect(reasons({ lastDoneAt: "2026-12-02T06:00:00Z" })).not.toContain("overdue");
  });
  it("flags UNR clients with no update for 3+ days", () => {
    expect(reasons({ hasUpcoming: true, isUnresponsive: true, lastTouchAt: "2026-12-07T06:00:00Z" })).toEqual(["unr_stalled"]);
    expect(reasons({ hasUpcoming: true, isUnresponsive: true, lastTouchAt: "2026-12-08T06:00:00Z" })).toEqual([]);
  });
  it("hides snoozed and paused clients", () => {
    expect(reasons({ snoozedUntil: "2026-12-11T00:00:00Z" })).toEqual([]);
    expect(reasons({ snoozedUntil: "2026-12-09T00:00:00Z" })).toEqual(["no_call"]);
    expect(reasons({ stage: "paused" })).toEqual([]);
  });
});

import { matchClientByName as _m, parseTextTask as _p } from "./coach-rules";
describe("Text reminder events", () => {
  it("reads follow-up vs reminder from the title", () => {
    expect(_p("Text - Harshit Bajaj for Workout Follow Up")?.kind).toBe("workout_followup");
    expect(_p("Text - Akash Rathod To Do Workout Today")?.kind).toBe("workout_reminder");
    expect(_p("Weekly call | A_1_Dhruv | Elevate Now")).toBeNull();
    expect(_p("Texture class")).toBeNull();
  });
  it("matches the client named in the title", () => {
    const clients = [{ full_name: "Satish" }, { full_name: "Satish Ramalingam" }];
    expect(_m("Satish Ramalingam - Workout Reminder Msg", clients)?.full_name).toBe("Satish Ramalingam");
  });
});

import { catchUpMessage, catchUpSprint, monthDaysRemaining, upcomingMonthCalls } from "./coach-rules";
describe("monthly catch-up sprint", () => {
  const now = new Date("2026-12-21T15:00:00+05:30");
  it("counts days left in the IST month including today", () => {
    expect(monthDaysRemaining(now)).toBe(11);
    expect(monthDaysRemaining(new Date("2026-12-31T23:00:00+05:30"))).toBe(1);
  });
  it("finds the earliest booked call later this month, ignoring yellow, ended and next-month calls", () => {
    const c = (start: string, colorId: string | null = null) => ({ clientId: "a", ehrId: "1", start, end: new Date(new Date(start).getTime() + 900_000).toISOString(), colorId });
    expect(upcomingMonthCalls([c("2026-12-28T12:00:00+05:30"), c("2026-12-23T12:00:00+05:30"), c("2026-12-22T12:00:00+05:30", "5"), c("2026-12-20T12:00:00+05:30"), c("2027-01-02T12:00:00+05:30")], now))
      .toEqual({ a: new Date("2026-12-23T12:00:00+05:30").toISOString() });
  });
  it("orders unbooked clients by fewest calls, puts booked clients last and leaves out paused and goal-met clients", () => {
    const cl = (id: string, stage = "weekly") => ({ id, full_name: id, stage });
    const r = catchUpSprint([cl("two"), cl("zero"), cl("one"), cl("booked"), cl("met"), cl("paused", "paused")],
      { two: { total: 2 }, one: { total: 1 }, met: { total: 3 } }, { booked: "2026-12-24T06:30:00.000Z" });
    expect(r.queue.map((e) => e.client.id)).toEqual(["zero", "one", "two", "booked"]);
    expect(r.queue[3]?.bookedFor).toBe("2026-12-24T06:30:00.000Z");
    expect([r.urgent, r.inProgress, r.onTrack, r.callsNeeded]).toEqual([2, 2, 1, 3 + 2 + 1 + 3]);
  });
  it("uses the zero-call and in-progress nudge texts", () => {
    expect(catchUpMessage("Rahul Shah", 0, "December")).toMatch(/^Hey Rahul! 👋 Dhruv here from ElevateNow\. We haven't had a chance/);
    expect(catchUpMessage("Rahul Shah", 2, "December")).toContain("We've done 2 of our 3 calls for December, and I want to make sure we get call #3 booked");
    expect(catchUpMessage("Rahul", 1, "December")).not.toMatch(/11\s*am|8\s*pm|working hours/i);
  });
});
