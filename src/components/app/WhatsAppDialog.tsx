import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Copy, Send } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { normalizePhone, whatsappLink } from "@/lib/coach-rules";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export type WhatsAppDraft = {
  title: string;
  kind: "onboarding" | "reminder" | "confirm" | "reschedule" | "reply";
  text: string;
  clientId: string | null;
  clientName: string;
  phone: string | null;
  eventId?: string | null;
};

export function WhatsAppDialog({
  draft,
  onClose,
  onSent,
}: {
  draft: WhatsAppDraft | null;
  onClose: () => void;
  onSent?: () => void;
}) {
  const queryClient = useQueryClient();
  const [text, setText] = useState("");
  const [phone, setPhone] = useState("");

  useEffect(() => {
    if (draft) {
      setText(draft.text);
      setPhone(draft.phone ?? "");
    }
  }, [draft]);

  async function send() {
    if (!draft) return;
    const digits = normalizePhone(phone);
    if (digits.length < 11) {
      toast.error("Add the client's WhatsApp number first");
      return;
    }
    window.open(whatsappLink(digits, text), "_blank", "noopener");
    const writes: PromiseLike<unknown>[] = [
      supabase.from("message_log").insert({
        client_id: draft.clientId,
        event_id: draft.eventId ?? null,
        kind: draft.kind,
        body: text,
      }),
    ];
    if (draft.clientId) {
      const patch: { phone?: string; onboarding_sent_at?: string; stage?: string } = {};
      if (digits !== normalizePhone(draft.phone)) patch.phone = digits;
      if (draft.kind === "onboarding") {
        patch.onboarding_sent_at = new Date().toISOString();
        patch.stage = "onboarding_sent";
      }
      if (Object.keys(patch).length) writes.push(supabase.from("clients").update(patch).eq("id", draft.clientId));
    }
    await Promise.all(writes);
    queryClient.invalidateQueries({ queryKey: ["clients"] });
    queryClient.invalidateQueries({ queryKey: ["calls"] });
    toast.success(`WhatsApp opened for ${draft.clientName} — tap send there`);
    onSent?.();
    onClose();
  }

  return (
    <Dialog open={!!draft} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{draft?.title}</DialogTitle>
          <DialogDescription>Check the message, then open it in WhatsApp to send.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="wa-phone">WhatsApp number</Label>
            <Input id="wa-phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98765 43210" inputMode="tel" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="wa-text">Message</Label>
            <Textarea id="wa-text" value={text} onChange={(e) => setText(e.target.value)} rows={10} className="font-sans text-sm" />
          </div>
        </div>
        <DialogFooter className="gap-2 sm:gap-2">
          <Button
            variant="outline"
            onClick={() => {
              navigator.clipboard.writeText(text);
              toast.success("Message copied");
            }}
          >
            <Copy /> Copy
          </Button>
          <Button variant="whatsapp" onClick={send}>
            <Send /> Open in WhatsApp
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
