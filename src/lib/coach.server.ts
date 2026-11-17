import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { mapSettings } from "./settings-shape";

type Ctx = { supabase: SupabaseClient<Database>; userId: string };

/** Only the coach account may touch the connected calendar. */
export async function requireCoach(ctx: Ctx) {
  const { data, error } = await ctx.supabase.rpc("has_role", { _user_id: ctx.userId, _role: "coach" });
  if (error) throw new Error(`Could not check access: ${error.message}`);
  if (!data) throw new Error("This account does not have coach access.");
}

export async function loadSettings(ctx: Ctx) {
  const { data, error } = await ctx.supabase
    .from("coach_settings")
    .select("*")
    .eq("user_id", ctx.userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return mapSettings(data);
}
