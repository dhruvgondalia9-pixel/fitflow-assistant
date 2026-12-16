import { supabase } from "@/integrations/supabase/client";
import { normalizePhone, whatsappLink } from "./coach-rules";

export type SendKind = string;

/** Opens WhatsApp with the message ready to send (works on phone and computer). */
export function openWhatsApp(phone: string, text: string) {
  window.open(whatsappLink(phone, text), "_blank", "noopener");
}

/** Records a sent message so the app can show ✓ "sent" next to it. */
export async function logMessage(opts: {
  clientId: string | null;
  eventId?: string | null | undefined;
  kind: SendKind;
  body: string;
  phoneUsed?: string;
  previousPhone?: string | null;
  requireSaved?: boolean;
}) {
  const writes: PromiseLike<unknown>[] = [
    supabase.from("message_log").insert({
      client_id: opts.clientId,
      event_id: opts.eventId ?? null,
      kind: opts.kind,
      body: opts.body,
    }),
  ];
  if (opts.clientId) {
    const patch: { phone?: string; onboarding_sent_at?: string; stage?: string } = {};
    if (opts.phoneUsed && opts.phoneUsed !== normalizePhone(opts.previousPhone)) patch.phone = opts.phoneUsed;
    if (opts.kind === "onboarding") patch.onboarding_sent_at = new Date().toISOString();
    if (Object.keys(patch).length) writes.push(supabase.from("clients").update(patch).eq("id", opts.clientId));
    if (opts.kind === "onboarding") {
      writes.push(supabase.from("clients").update({ stage: "onboarding_sent" }).eq("id", opts.clientId).eq("stage", "new"));
    }
  }
  const results = await Promise.all(writes);
  for (const result of results) {
    if (opts.requireSaved && result && typeof result === "object" && "error" in result && result.error) {
      throw new Error("WhatsApp opened, but its history could not be saved. Please refresh and try again.");
    }
  }
}
