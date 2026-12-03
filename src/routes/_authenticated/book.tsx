import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CalendarCheck2, ExternalLink, Loader2, MessageCircle, Repeat } from "lucide-react";
import { toast } from "sonner";
import { ClientPicker } from "@/components/app/ClientPicker";
import { PageHeader } from "@/components/app/PageHeader";
import { SlotPicker } from "@/components/app/SlotPicker";
import { WhatsAppDialog, type WhatsAppDraft } from "@/components/app/WhatsAppDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { bookCall } from "@/lib/calendar.functions";
import {
  CALL_TYPES,
  buildTitle,
  formatDateShort,
  formatTime12,
  istDateKey,
  nextCallTypeForStage,
  toIstIso,
  type CallType,
} from "@/lib/coach-rules";
import { buildMessage } from "@/lib/messages";
import { clientsQuery, settingsQuery } from "@/lib/queries";
import { cn } from "@/lib/utils";

type BookSearch = {
  clientId?: string | undefined;
  type?: CallType | undefined;
  date?: string | undefined;
  time?: string | undefined;
};

export const Route = createFileRoute("/_authenticated/book")({
  validateSearch: (s: Record<string, unknown>): BookSearch => ({
    clientId: typeof s["clientId"] === "string" ? s["clientId"] : undefined,
    type: s["type"] === "ob" || s["type"] === "demo" || s["type"] === "weekly" ? s["type"] : undefined,
    date: typeof s["date"] === "string" ? s["date"] : undefined,
    time: typeof s["time"] === "string" ? s["time"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Book a call — Elevate Coach Desk" },
      { name: "description", content: "Book an assessment, demo or weekly call on Google Calendar." },
      { property: "og:title", content: "Book a call — Elevate Coach Desk" },
      { property: "og:description", content: "Book an assessment, demo or weekly call on Google Calendar." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BookPage,
});

type Booked = { eventId: string; title: string; start: string; link: string | null; htmlLink: string | null; recurring: boolean };

function BookPage() {
  const search = Route.useSearch();
  const queryClient = useQueryClient();
  const book = useServerFn(bookCall);
  const { data: clients = [] } = useQuery(clientsQuery);
  const { data: settings } = useQuery(settingsQuery);

  const [clientId, setClientId] = useState<string | null>(search.clientId ?? null);
  const [type, setType] = useState<CallType>(search.type ?? "ob");
  const [dateKey, setDateKey] = useState(search.date ?? istDateKey());
  const [time, setTime] = useState(search.time ?? "");
  const [saving, setSaving] = useState(false);
  const [booked, setBooked] = useState<Booked | null>(null);
  const [draft, setDraft] = useState<WhatsAppDraft | null>(null);

  const client = clients.find((c) => c.id === clientId) ?? null;

  useEffect(() => {
    if (client && !search.type) setType(nextCallTypeForStage(client.stage));
  }, [client?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit() {
    if (!client || !time) return;
    setSaving(true);
    try {
      const result = await book({ data: { clientId: client.id, type, startIso: toIstIso(dateKey, time) } });
      setBooked(result);
      toast.success("Added to your Google Calendar");
      queryClient.invalidateQueries({ queryKey: ["calls"] });
      queryClient.invalidateQueries({ queryKey: ["day"] });
      queryClient.invalidateQueries({ queryKey: ["clients"] });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const spec = CALL_TYPES[type];

  return (
    <div>
      <PageHeader eyebrow="Google Calendar" title="Book a call" />

      {booked && client && (
        <div className="surface-card mb-8 border-success/40 bg-success/5 p-6 animate-rise">
          <div className="flex items-start gap-3">
            <CalendarCheck2 className="mt-0.5 size-6 text-success" />
            <div className="flex-1">
              <p className="font-display text-xl font-bold">
                Booked for {formatDateShort(booked.start)} at {formatTime12(booked.start)}
                {booked.recurring && <span className="text-muted-foreground"> · repeats weekly</span>}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">{booked.title}</p>
              {!booked.link && (
                <p className="mt-3 rounded-md bg-warning/20 px-3 py-2 text-sm text-warning-foreground">
                  No Zoom link yet. Open the event in Google Calendar and click "Add Zoom Meeting" — reminders pick it up
                  automatically. Or save a default Zoom link in Settings.
                </p>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                {type !== "demo" && (
                  <Button
                    variant="whatsapp"
                    onClick={() =>
                      settings &&
                      setDraft({
                        title: `Send call details to ${client.full_name}`,
                        kind: "confirm",
                        text: buildMessage("confirm", settings, { clientName: client.full_name, type, start: booked.start, link: booked.link }),
                        clientId: client.id,
                        clientName: client.full_name,
                        phone: client.phone,
                        eventId: booked.eventId,
                        link: booked.link ?? settings.defaultZoomLink,
                      })
                    }
                  >
                    <MessageCircle /> Send details on WhatsApp
                  </Button>
                )}
                {booked.htmlLink && (
                  <Button asChild variant="outline">
                    <a href={booked.htmlLink} target="_blank" rel="noreferrer">
                      Open in Calendar <ExternalLink />
                    </a>
                  </Button>
                )}
                <Button variant="ghost" onClick={() => { setBooked(null); setTime(""); }}>
                  Book another
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 [&>*]:min-w-0 lg:grid-cols-[1fr_1.1fr]">
        <div className="surface-card space-y-6 p-6">
          <div className="space-y-1.5">
            <Label>Client</Label>
            <ClientPicker value={clientId} onChange={setClientId} />
            {clients.length === 0 && (
              <p className="text-xs text-muted-foreground">
                No clients yet — <Link to="/clients" className="font-semibold text-primary underline">add or import them</Link>.
              </p>
            )}
            {client && !client.ehr_id && <p className="text-xs text-destructive">This client needs an EHR ID before booking.</p>}
          </div>

          <div className="space-y-1.5">
            <Label>Call type</Label>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(CALL_TYPES) as CallType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setType(t)}
                  className={cn(
                    "rounded-lg border p-3 text-left transition-all",
                    type === t ? "border-primary bg-primary text-primary-foreground shadow-[var(--shadow-card)]" : "border-border bg-card hover:border-primary/50",
                  )}
                >
                  <span className="block text-sm font-bold">{CALL_TYPES[t].short}</span>
                  <span className={cn("flex items-center gap-1 text-xs", type === t ? "text-primary-foreground/70" : "text-muted-foreground")}>
                    {CALL_TYPES[t].duration} min {CALL_TYPES[t].recurring && <Repeat className="size-3" />}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="b-date">Date</Label>
              <Input id="b-date" type="date" value={dateKey} onChange={(e) => setDateKey(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="b-time">Time</Label>
              <Input id="b-time" type="time" step={900} value={time} onChange={(e) => setTime(e.target.value)} />
            </div>
          </div>

          {client && settings && (
            <div className="rounded-lg bg-muted p-3">
              <p className="eyebrow">Calendar title</p>
              <p className="mt-1 break-words text-sm font-medium">
                {buildTitle(type, client.full_name, client.ehr_id || "EHRID", settings.coachName)}
              </p>
              {spec.recurring && <p className="mt-1 text-xs text-muted-foreground">Repeats every week on the same day and time.</p>}
            </div>
          )}

          <Button className="h-11 w-full" variant="energy" disabled={!client || !client.ehr_id || !time || saving} onClick={submit}>
            {saving && <Loader2 className="animate-spin" />}
            {time ? `Book ${formatTime12(toIstIso(dateKey, time))}, ${formatDateShort(toIstIso(dateKey, time))}` : "Pick a time"}
          </Button>
        </div>

        <div className="surface-card p-6">
          <h2 className="mb-4 text-lg font-bold">Your day · {formatDateShort(toIstIso(dateKey || istDateKey(), "12:00"))}</h2>
          {dateKey && <SlotPicker dateKey={dateKey} durationMin={spec.duration} time={time} onTimeChange={setTime} />}
        </div>
      </div>
      <WhatsAppDialog draft={draft} onClose={() => setDraft(null)} />
    </div>
  );
}
