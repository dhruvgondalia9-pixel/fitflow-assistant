import { describe, expect, it } from "vitest";
import {
  CALL_TYPES,
  DEFAULT_TEMPLATES,
  buildTitle,
  checkSlot,
  computeFreeSlots,
  fillTemplate,
  normalizePhone,
  parseTitle,
  toIstIso,
} from "./coach-rules";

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
    expect(text.startsWith("Hi Riya, Dhruv this side from ElevateNow !!")).toBe(true);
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
