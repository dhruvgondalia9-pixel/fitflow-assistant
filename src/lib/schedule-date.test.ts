import { describe, expect, it } from "vitest";
import { scheduleDate } from "./schedule-date";
import { addDaysKey } from "./coach-rules";

describe("Schedule date browsing", () => {
  const today = "2026-12-17";
  it("accepts specific previous and future dates without restricting browsing", () => {
    expect(scheduleDate("2026-11-10", today)).toBe("2026-11-10");
    expect(scheduleDate("2027-01-05", today)).toBe("2027-01-05");
  });
  it("falls back to today for missing, malformed, or impossible dates", () => {
    for (const value of [undefined, "", "yesterday", "2026-13-01", "2026-02-30", "2026-2-01"]) {
      expect(scheduleDate(value, today)).toBe(today);
    }
    expect(scheduleDate("2028-02-29", today)).toBe("2028-02-29");
  });
  it("moves to previous and next days across month and year boundaries", () => {
    expect(addDaysKey("2027-01-01", -1)).toBe("2026-12-31");
    expect(addDaysKey("2026-12-31", 1)).toBe("2027-01-01");
  });
});