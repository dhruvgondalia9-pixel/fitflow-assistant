import { afterEach, expect, it, vi } from "vitest";
import { deferAuthTransition } from "./auth-transitions";
afterEach(() => vi.useRealTimers());
it("releases the auth callback before account checks and navigation run", () => {
  vi.useFakeTimers();
  const work = vi.fn();
  deferAuthTransition("SIGNED_IN", work);
  expect(work).not.toHaveBeenCalled();
  vi.runAllTimers();
  expect(work).toHaveBeenCalledTimes(1);
});
it("does not refetch on token refresh or initial session", () => {
  vi.useFakeTimers();
  const work = vi.fn();
  deferAuthTransition("TOKEN_REFRESHED", work);
  deferAuthTransition("INITIAL_SESSION", work);
  vi.runAllTimers();
  expect(work).not.toHaveBeenCalled();
});