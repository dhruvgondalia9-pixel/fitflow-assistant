import { describe, expect, it } from "vitest";
import { matchesClientSearch } from "./utils";

describe("Today client search", () => {
  it("matches client names case-insensitively with surrounding spaces", () => {
    expect(matchesClientSearch("Priya Shah", "652610", " PRIYA ")).toBe(true);
    expect(matchesClientSearch("Priya Shah", "652610", "Akash")).toBe(false);
  });
  it("matches partial EHR IDs for calls and linked text tasks", () => {
    expect(matchesClientSearch("Priya Shah", "652610", "261")).toBe(true);
    expect(matchesClientSearch("Priya Shah", "652610", "999")).toBe(false);
  });
  it("clearing restores all entries including unlinked text tasks", () => {
    expect(matchesClientSearch("Priya Shah", null, "")).toBe(true);
    expect(matchesClientSearch("Priya Shah", undefined, "652610")).toBe(false);
  });
});
