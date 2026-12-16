import {
  CalendarClock,
  Check,
  CircleCheck,
  CircleSlash,
  ExternalLink,
  MessageCircle,
  MoreHorizontal,
  PencilLine,
  Undo2,
  Video,
} from "lucide-react";
import type { CallDTO } from "@/lib/calendar.functions";
import { useState } from "react";
import {
  CALL_TEMPLATES,
  TEMPLATE_LABELS,
  formatDateShort,
  formatTime12,
  istDateKey,
  suggestedMessages,
  type TemplateKey,
} from "@/lib/coach-rules";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { CallActionsApi } from "./CallActions";
import { CallTypeBadge } from "./CallTypeBadge";
import { ZoomAudioButton } from "./ZoomAudioButton";
import { MonthlyCallProgress } from "./MonthlyCallProgress";

const MENU_MESSAGES: TemplateKey[] = [...CALL_TEMPLATES, "workout"];

export function CallRow({ call, actions, showDate = false, focused = false }: { call: CallDTO; actions: CallActionsApi; showDate?: boolean; focused?: boolean }) {
  const { status } = call;
  const suggestions = suggestedMessages(call);
  const busy = actions.busyId === call.eventId;
  const sent = (k: TemplateKey) => call.sentKinds.includes(k);
  const isToday = istDateKey(call.start) === istDateKey();
  const [addLink, setAddLink] = useState(false);
  const canAddLink = !!call.link;

  return (
    <div id={`${focused ? "focus" : "call"}-${call.eventId}`} className="@container scroll-mt-24">
    <div
      className={cn(
        "surface-card relative grid grid-cols-1 gap-3 overflow-hidden p-4 @2xl:grid-cols-[15rem_minmax(0,1fr)] @2xl:items-center",
        status === "missed" && "border-missed bg-missed/15",
        status === "done" && "opacity-90",
        focused && "call-focus",
        status !== "done" && "animate-rise",
      )}
    >
      {status === "missed" && <span className="missed-stripes absolute inset-y-0 left-0 w-1.5" aria-hidden />}
      {status === "live" && <span className="absolute inset-y-0 left-0 w-1.5 bg-accent" aria-hidden />}
      <div className="flex items-center gap-4">
        <div className="w-24">
          <div className="tabular whitespace-nowrap font-display text-xl font-bold">{formatTime12(call.start)}</div>
          {(showDate || !isToday) && <div className="text-xs text-muted-foreground">{formatDateShort(call.start)}</div>}
        </div>
        <CallTypeBadge type={call.type} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="break-words text-lg font-semibold">{call.clientName}</p>
          {status === "missed" && <Badge variant="missed">Not done · needs new slot</Badge>}
          {status === "live" && (
            <Badge variant="success" className="gap-1.5">
              <span className="size-1.5 animate-pulse-dot rounded-full bg-success" /> On now
            </Badge>
          )}
          {status === "done" && <span className="text-xs font-medium text-muted-foreground">Done</span>}
        </div>
        <p className="truncate text-xs text-muted-foreground">
          EHR {call.ehrId || "—"}
          {!call.clientPhone && <span className="ml-2 text-warning-foreground">· no WhatsApp number saved</span>}
          {!call.link && <span className="ml-2 text-destructive">· no Zoom link yet</span>}
        </p>
        <MonthlyCallProgress clientId={call.clientId} ehrId={call.ehrId} />
      </div>
      <div className="flex flex-wrap items-center gap-2 @2xl:col-span-2">
        <ZoomAudioButton phone={call.clientPhone} name={call.clientName} />
        {call.link && status !== "missed" && (
          <Button asChild variant="soft" size="icon" className="border border-border" aria-label="Open Zoom">
            <a href={call.link} target="_blank" rel="noreferrer">
              <Video />
            </a>
          </Button>
        )}
        {!call.link && call.htmlLink && status !== "done" && (
          <Button asChild variant="ghost" size="sm">
            <a href={call.htmlLink} target="_blank" rel="noreferrer">
              Add Zoom <ExternalLink />
            </a>
          </Button>
        )}

        {status === "missed" && (
          <Button variant="energy" size="sm" onClick={() => actions.reschedule(call)}>
            <CalendarClock /> Reschedule
          </Button>
        )}
        {(
          <label className="zoom-link-toggle">
            <Checkbox checked={addLink} disabled={!canAddLink} onCheckedChange={(v) => setAddLink(v === true)} aria-label="Add Zoom link" /> Add Zoom link
          </label>
        )}
        {suggestions.map((k) => (
          <Button key={k} className="max-sm:grow max-sm:px-4" variant={sent(k) ? "outline" : "whatsapp"} size="sm" onClick={() => { void actions.sendNow(call, k, addLink); setAddLink(false); }}>
            {sent(k) ? <Check /> : <MessageCircle />}
            {TEMPLATE_LABELS[k]}
          </Button>
        ))}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={`More for ${call.clientName}`}>
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuLabel>
              Send on WhatsApp{addLink ? " · with link" : " · without link"}
            </DropdownMenuLabel>
            {MENU_MESSAGES.map((k) => (
              <DropdownMenuItem key={k} onSelect={() => { void actions.sendNow(call, k, addLink); setAddLink(false); }}>
                <MessageCircle /> {TEMPLATE_LABELS[k]}
                {sent(k) && <Check className="ml-auto text-success" />}
              </DropdownMenuItem>
            ))}
            <DropdownMenuItem onSelect={() => actions.edit(call, suggestions[0] ?? "confirm", addLink)}>
              <PencilLine /> Edit a message first…
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>This call</DropdownMenuLabel>
            {status !== "missed" && (
              <DropdownMenuItem onSelect={() => actions.reschedule(call)}>
                <CalendarClock /> Reschedule
              </DropdownMenuItem>
            )}
            {status === "missed" ? (
              <>
                <DropdownMenuItem onSelect={() => actions.setStatus(call, "done")}>
                  <CircleCheck /> It happened — mark done
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => actions.setStatus(call, "clear")}>
                  <Undo2 /> Remove yellow mark
                </DropdownMenuItem>
              </>
            ) : (
              <DropdownMenuItem onSelect={() => actions.setStatus(call, "missed")}>
                <CircleSlash /> Mark not done (yellow)
              </DropdownMenuItem>
            )}
            {call.htmlLink && (
              <DropdownMenuItem asChild>
                <a href={call.htmlLink} target="_blank" rel="noreferrer">
                  <ExternalLink /> Open in Google Calendar
                </a>
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {isToday && new Date(call.start).getTime() <= Date.now() && (
        <div className="col-span-full border-t border-border pt-3" aria-label={`Mark outcome for ${call.clientName}`}>
          <p className="mb-2 text-xs font-semibold text-muted-foreground">Mark outcome</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="soft" disabled={busy} onClick={() => actions.setStatus(call, "video")}><Video /> Done (Video)</Button>
            <Button size="sm" variant="soft" disabled={busy} onClick={() => actions.setStatus(call, "audio")}><CircleCheck /> Done (Audio)</Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => actions.setStatus(call, "missed")}><CircleSlash /> Not Done / Missed</Button>
          </div>
        </div>
      )}
    </div>
    </div>
  );
}
