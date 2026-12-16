import { Phone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { normalizePhone, zoomPhoneLink } from "@/lib/coach-rules";

export function ZoomAudioButton({ phone, name }: { phone: string | null; name: string }) {
  const link = zoomPhoneLink(phone);
  return <Button variant="soft" size="icon" className="border border-border" disabled={!link} aria-label={`Zoom audio call for ${name}`} title={link ? "Zoom audio call · requires Zoom Phone; Android copies the number" : "Add the client's phone number first"} onClick={async () => {
    if (!link) return;
    if (/Android/i.test(navigator.userAgent)) {
      try {
        await navigator.clipboard.writeText(`+${normalizePhone(phone)}`);
        toast.success("Number copied — paste it into Zoom Phone to call.");
      } catch { toast.error(`Copy this number into Zoom Phone: +${normalizePhone(phone)}`); }
    } else window.location.href = link;
  }}><Phone /></Button>;
}