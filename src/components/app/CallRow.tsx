import { CalendarClock, Check, ExternalLink, MessageCircle, Video } from "lucide-react";
import type { CallDTO } from "@/lib/calendar.functions";
import { formatTime12 } from "@/lib/coach-rules";
import { Button } from "@/components/ui/button";
import { CallTypeBadge } from "./CallTypeBadge";
import { cn } from "@/lib/utils";

export function CallRow({
  call,
  primaryAction,
  onPrimary,
  onReschedule,
}: {
  call: CallDTO;
  primaryAction: "reminder" | "confirm";
  onPrimary: () => void;
  onReschedule: () => void;
}) {
  const sent = call.sentKinds.includes(primaryAction);
  const past = new Date(call.end).getTime() < Date.now();
  return (
    <div
      className={cn(
        "surface-card flex flex-col gap-4 p-4 sm:flex-row sm:items-center",
        past ? "opacity-55" : "animate-rise",
      )}
    >
      <div className="flex items-center gap-4 sm:w-60 sm:shrink-0">
        <div className="tabular w-24 whitespace-nowrap font-display text-xl font-bold">{formatTime12(call.start)}</div>
        <CallTypeBadge type={call.type} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{call.clientName}</p>
        <p className="truncate text-xs text-muted-foreground">
          EHR {call.ehrId || "—"}
          {!call.clientPhone && <span className="ml-2 text-warning-foreground">· no WhatsApp number saved</span>}
          {!call.link && <span className="ml-2 text-destructive">· no Zoom link yet</span>}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {call.link ? (
          <Button asChild variant="ghost" size="icon" aria-label="Open Zoom">
            <a href={call.link} target="_blank" rel="noreferrer">
              <Video />
            </a>
          </Button>
        ) : (
          call.htmlLink && (
            <Button asChild variant="ghost" size="sm">
              <a href={call.htmlLink} target="_blank" rel="noreferrer">
                Add Zoom <ExternalLink />
              </a>
            </Button>
          )
        )}
        <Button variant="soft" size="sm" onClick={onReschedule}>
          <CalendarClock /> Reschedule
        </Button>
        <Button variant={sent ? "outline" : "whatsapp"} size="sm" onClick={onPrimary}>
          {sent ? <Check /> : <MessageCircle />}
          {sent ? "Sent · resend" : primaryAction === "reminder" ? "Send reminder" : "Send details"}
        </Button>
      </div>
    </div>
  );
}
