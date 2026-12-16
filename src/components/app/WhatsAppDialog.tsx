import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Copy, Send } from "lucide-react";
import { toast } from "sonner";
import { normalizePhone, toggleLinkInText } from "@/lib/coach-rules";
import { Checkbox } from "@/components/ui/checkbox";
import { logMessage, openWhatsApp } from "@/lib/whatsapp-send";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MessageVariationControls } from "./MessageVariationControls";

export type WhatsAppDraft = {
  title: string;
  kind: string;
  text: string;
  clientId: string | null;
  clientName: string;
  phone: string | null;
  eventId?: string | null;
  /** Zoom link available only when the checkbox is selected. */
  link?: string | null;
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
  const [withLink, setWithLink] = useState(false);

  useEffect(() => {
    if (draft) {
      setText(toggleLinkInText(draft.text, draft.link ?? "", false));
      setPhone(draft.phone ?? "");
      setWithLink(false);
    }
  }, [draft]);

  async function send() {
    if (!draft) return;
    const digits = normalizePhone(phone);
    if (digits.length < 11) {
      toast.error("Add the client's WhatsApp number first");
      return;
    }
    const outgoing = toggleLinkInText(text, draft.link ?? "", withLink);
    openWhatsApp(digits, outgoing);
    try { await logMessage({
      clientId: draft.clientId,
      eventId: draft.eventId,
      kind: draft.kind,
      body: outgoing,
      phoneUsed: digits,
      previousPhone: draft.phone,
      requireSaved: true,
    }); } catch (e) { toast.error((e as Error).message); return; }
    queryClient.invalidateQueries({ queryKey: ["clients"] });
    queryClient.invalidateQueries({ queryKey: ["calls"] });
    queryClient.invalidateQueries({ queryKey: ["missed"] });
    queryClient.invalidateQueries({ queryKey: ["unr-log"] });
    toast.success(`WhatsApp opened for ${draft.clientName} — tap send there`);
    onSent?.();
    onClose();
  }

  return (
    <Dialog open={!!draft} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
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
            {draft && <MessageVariationControls key={`${draft.eventId ?? draft.clientId ?? "draft"}:${draft.kind}`} source={draft.text} text={text} kind={draft.kind} clientName={draft.clientName} link={draft.link ?? ""} withLink={withLink} onChange={setText} />}
            <Textarea id="wa-text" value={text} onChange={(e) => setText(e.target.value)} rows={10} className="font-sans text-sm" />
          </div>
          <>
            <label className="zoom-link-toggle">
              <Checkbox
                checked={withLink}
                disabled={!draft?.link}
                onCheckedChange={(v) => {
                  const on = v === true;
                  setWithLink(on);
                  setText(toggleLinkInText(text, draft?.link ?? "", on));
                }}
              />
              Add Zoom link
            </label>
            {!draft?.link && <p className="text-xs text-muted-foreground">No Zoom link available for this message.</p>}
          </>
        </div>
        <DialogFooter className="gap-2 sm:gap-2">
          <Button
            variant="outline"
            onClick={() => {
              navigator.clipboard.writeText(toggleLinkInText(text, draft?.link ?? "", withLink));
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
