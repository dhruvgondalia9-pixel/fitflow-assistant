import { describe, expect, it } from "vitest";
import { callOutcomePatch, matchesMonthlyFilter, monthlyCallCounts, morningReminderCalls } from "./coach-rules";

describe("quick Calendar outcomes", () => {
  const priv = { app: "elevate-desk", clientId: "client", callType: "weekly" };
  it("video is blue and preserves client metadata", () => {
    expect(callOutcomePatch("video", "5", priv)).toEqual({ colorId: "9", extendedProperties: { private: { ...priv, callStatus: "done", prevColorId: "" } } });
  });
  it("audio is sage and marks done", () => {
    expect(callOutcomePatch("audio", "9", priv).colorId).toBe("2");
    expect(callOutcomePatch("audio", "9", priv).extendedProperties.private.callStatus).toBe("done");
  });
  it("missed is yellow and saves the original colour only once", () => {
    const first = callOutcomePatch("missed", "2", priv);
    expect(first.colorId).toBe("5");
    expect(first.extendedProperties.private.prevColorId).toBe("2");
    expect(callOutcomePatch("missed", "5", first.extendedProperties.private).extendedProperties.private.prevColorId).toBe("2");
  });
  it("clearing restores the original colour and removes the missed status", () => {
    expect(callOutcomePatch("clear", "5", { ...priv, prevColorId: "2" })).toEqual({ colorId: "2", extendedProperties: { private: { ...priv, prevColorId: "", callStatus: "" } } });
  });
  it("completed video/audio outcomes count but missed does not", () => {
    const calls = (["video", "audio", "missed"] as const).map((outcome) => ({ eventId: outcome, clientId: "client", ehrId: "1", start: "2026-12-16T12:00:00+05:30", end: "2026-12-16T12:15:00+05:30", colorId: callOutcomePatch(outcome, null, priv).colorId ?? null }));
    expect(monthlyCallCounts(calls, new Date("2026-12-16T14:00:00+05:30"))["client"]).toEqual({ video: 1, audio: 1, total: 2, remaining: 1 });
  });
});

describe("monthly client deficit filters", () => {
  it("needs calls includes zero and one only", () => { expect([0, 1, 2, 3, 4].filter((n) => matchesMonthlyFilter(n, "needs"))).toEqual([0, 1]); });
  it("in progress includes exactly two", () => { expect([0, 1, 2, 3, 4].filter((n) => matchesMonthlyFilter(n, "progress"))).toEqual([2]); });
  it("goal met includes three and more", () => { expect([0, 1, 2, 3, 4].filter((n) => matchesMonthlyFilter(n, "met"))).toEqual([3, 4]); });
});

describe("manual morning reminder queue", () => {
  it("excludes yellow, already opened and temporarily skipped calls", () => {
    const calls = [
      { eventId: "pending", status: "upcoming", sentKinds: [] },
      { eventId: "yellow", status: "missed", sentKinds: [] },
      { eventId: "logged", status: "done", sentKinds: ["reminder"] },
      { eventId: "opened", status: "live", sentKinds: [] },
      { eventId: "skipped", status: "upcoming", sentKinds: [] },
    ] as const;
    const mutable = calls.map((c) => ({ ...c, sentKinds: [...c.sentKinds] }));
    expect(morningReminderCalls(mutable, ["opened"], ["skipped"]).map((c) => c.eventId)).toEqual(["pending"]);
    expect(morningReminderCalls(mutable, ["opened"]).map((c) => c.eventId)).toEqual(["pending", "skipped"]);
  });
});