import type { AuthChangeEvent } from "@supabase/supabase-js";

/** Auth callbacks hold the session lock. Run router/network work after it releases. */
export function deferAuthTransition(event: AuthChangeEvent, work: () => void) {
  if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return undefined;
  return setTimeout(work, 0);
}