import { describe, expect, it } from "vitest";
import { MESSAGE_TONES, TEMPLATE_KEYS, messageVariation, protectMessageFacts, restoreMessageFacts } from "./coach-rules";
import { buildMessage } from "./messages";
import { mapSettings } from "./settings-shape";

const settings = mapSettings(null);
const opts = { clientName: "Asha Patel", type: "weekly" as const, start: "2026-12-17T15:30:00+05:30", link: "https://zoom.us/j/123" };
describe("message variation rules", () => {
  it.each(TEMPLATE_KEYS)("offers four distinct variants for %s without unrequested links or hours", (kind) => {
    const variants = Array.from({ length: 4 }, (_, variation) => buildMessage(kind, settings, { ...opts, variation }));
    expect(new Set(variants).size).toBe(4);
    for (const text of variants) { expect(text).toContain("Asha"); expect(text).not.toContain("zoom.us"); expect(text).not.toMatch(/11am|8pm|working hours/i); }
  });
  it.each(MESSAGE_TONES)("preserves booking name, date, time and optional link in %s", (tone) => {
    const text = buildMessage("reschedule", settings, { ...opts, tone, variation: 2, addLink: true });
    expect(text).toContain("Asha"); expect(text).toContain("17 Dec"); expect(text).toContain("3:30 PM"); expect(text).toContain("weekly call"); expect(text).toContain("moved"); expect(text.split(opts.link).length).toBe(2);
  });
  it("keeps custom coach factual content through tone changes", () => {
    const text = messageVariation("Hi Asha! Please check exercise 4, do 12 reps, and call tomorrow at 3:30 PM.", "custom", "Asha Patel", "professional", 1);
    expect(text).toContain("exercise 4, do 12 reps, and call tomorrow at 3:30 PM."); expect(text).not.toMatch(/\p{Extended_Pictographic}/u);
  });
  it("preserves short-reminder minutes and call type across all variations", () => {
    for (let variation = 0; variation < 4; variation++) {
      const text = buildMessage("reminder10", settings, { ...opts, variation });
      expect(text).toContain("weekly call starts in 10 minutes");
      expect(text).not.toContain("we have a call today,");
    }
  });
  it("wraps the dice to the first variation", () => {
    expect(messageVariation("We have a call today.", "reminder", "Asha", "friendly", 4)).toBe(messageVariation("We have a call today.", "reminder", "Asha", "friendly", 0));
  });
  it("protects names, times, booking context, URLs and placeholders through AI", () => {
    const text = "Hi Asha, your weekly call is booked tomorrow, Thu 17 Dec at 3:30 PM. {link} https://zoom.us/j/123";
    const { masked, facts } = protectMessageFacts(text, "Asha Patel");
    expect(masked).not.toContain("Asha"); expect(masked).not.toContain("tomorrow");
    expect(restoreMessageFacts(masked.replace("Hi", "Hello"), facts)).toBe(text.replace("Hi", "Hello"));
  });
  it.each(["missing", "duplicate", "invented-time", "invented-link", "hours"])("rejects %s and keeps the original available", (caseName) => {
    const { masked, facts } = protectMessageFacts("Hi Asha, call at 3:30 PM.", "Asha");
    const bad = caseName === "missing" ? masked.replace("[[FACT_0]]", "") : caseName === "duplicate" ? masked + "[[FACT_0]]" : caseName === "invented-time" ? masked + " at 5 PM" : caseName === "invented-link" ? masked + " https://example.com" : masked + " working hours";
    expect(() => restoreMessageFacts(bad, facts)).toThrow();
  });
});
