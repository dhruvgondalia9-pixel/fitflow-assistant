import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { mapSettings } from "./settings-shape";
import type { Tables } from "@/integrations/supabase/types";
import { addDaysKey, toIstIso, UNR_TEMPLATES } from "./coach-rules";

export type Client = Tables<"clients">;

export const accessQuery = queryOptions({
  queryKey: ["access"],
  queryFn: async () => {
    const { data: auth } = await supabase.auth.getUser();
    const user = auth.user;
    if (!user) return { user: null, isCoach: false };
    const { data } = await supabase.from("user_roles").select("role").eq("user_id", user.id);
    return {
      user: { id: user.id, email: user.email ?? "", name: (user.user_metadata?.["full_name"] as string) ?? "" },
      isCoach: (data ?? []).some((r) => r.role === "coach"),
    };
  },
  staleTime: 5 * 60_000,
});

export const settingsQuery = queryOptions({
  queryKey: ["settings"],
  queryFn: async () => {
    const { data, error } = await supabase.from("coach_settings").select("*").maybeSingle();
    if (error) throw new Error(error.message);
    return mapSettings(data);
  },
  staleTime: 60_000,
});

export const clientsQuery = queryOptions({
  queryKey: ["clients"],
  queryFn: async () => {
    const { data, error } = await supabase.from("clients").select("*").order("full_name");
    if (error) throw new Error(error.message);
    return data as Client[];
  },
});

export function unrLogQuery(dateKey: string) {
  return queryOptions({
    queryKey: ["unr-log", dateKey],
    queryFn: async () => {
      const { data, error } = await supabase.from("message_log").select("client_id, kind, created_at")
        .in("kind", UNR_TEMPLATES).gte("created_at", toIstIso(dateKey, "00:00"))
        .lt("created_at", toIstIso(addDaysKey(dateKey, 1), "00:00"));
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });
}

/** "Not done" / moved history for calls that were planned on a given IST day. */
export function activityQuery(dateKey: string) {
  return queryOptions({
    queryKey: ["activity", dateKey],
    queryFn: async () => {
      const from = `${dateKey}T00:00:00+05:30`;
      const to = new Date(new Date(from).getTime() + 24 * 3600_000).toISOString();
      const { data, error } = await supabase
        .from("call_activity")
        .select("event_id, action, call_type, client_name, call_start, new_start, created_at")
        .gte("call_start", new Date(from).toISOString())
        .lt("call_start", to)
        .order("created_at");
      if (error) throw new Error(error.message);
      return data ?? [];
    },
  });
}
