import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, ChevronLeft, ChevronRight, List, Loader2 } from "lucide-react";
import { CallRow } from "@/components/app/CallRow";
import { DayTimeline } from "@/components/app/DayTimeline";
import { EmptyState, PageHeader } from "@/components/app/PageHeader";
import { useCallActions } from "@/components/app/CallActions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { OtherEventDTO } from "@/lib/calendar.functions";
import { DEFAULT_HOURS, addDaysKey, formatDateKey, formatTime12, istDateKey } from "@/lib/coach-rules";
import { settingsQuery } from "@/lib/queries";
import { useCalls } from "@/lib/use-calls";
import { scheduleDate } from "@/lib/schedule-date";

export const Route = createFileRoute("/_authenticated/schedule")({
  validateSearch: (s: Record<string, unknown>): { date?: string; view?: string } => ({
    ...(typeof s["date"] === "string" ? { date: s["date"] } : {}),
    ...(typeof s["view"] === "string" ? { view: s["view"] } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Schedule — Elevate Coach Desk" },
      { name: "description", content: "Browse client calls and calendar events by date, including previous days." },
      { property: "og:title", content: "Schedule — Elevate Coach Desk" },
      { property: "og:description", content: "Browse client calls and calendar events by date, including previous days." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SchedulePage,
});

function onDay(o: OtherEventDTO, d: string) {
  const noon = new Date(`${d}T12:00:00+05:30`).toISOString();
  return o.allDay ? o.start <= noon && o.end > noon : istDateKey(o.start) === d;
}

function SchedulePage() {
  const today = istDateKey();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const picked = scheduleDate(search.date, today);
  const view = search.view === "day" ? "day" : "list";
  const setPicked = (date: string) => void navigate({ search: (prev) => ({ ...prev, date }), resetScroll: false });
  const setView = (nextView: "list" | "day") => void navigate({ search: (prev) => ({ ...prev, view: nextView }), resetScroll: false });
  const { data, isLoading, error } = useCalls(picked, view === "day" ? 1 : 7);
  const { data: settings } = useQuery(settingsQuery);
  const actions = useCallActions();
  const days = Array.from({ length: 7 }, (_, i) => addDaysKey(picked, i));
  const dayLabel = (d: string) => d === today ? "Today" : d === addDaysKey(today, 1) ? "Tomorrow" : d === addDaysKey(today, -1) ? "Yesterday" : formatDateKey(d);

  return (
    <div>
      <PageHeader eyebrow="Browse your calendar" title="Schedule">
        <div className="flex rounded-lg border border-border bg-card p-0.5">
          <Button aria-pressed={view === "list"} variant={view === "list" ? "default" : "ghost"} size="sm" onClick={() => setView("list")}>
            <List /> List
          </Button>
          <Button aria-pressed={view === "day"} variant={view === "day" ? "default" : "ghost"} size="sm" onClick={() => setView("day")}>
            <CalendarDays /> Day view
          </Button>
        </div>
      </PageHeader>
      <section aria-label="Calendar date navigation" className="surface-card mb-6 p-4">
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1 basis-40">
            <label htmlFor="schedule-date" className="mb-2 block text-sm font-semibold">Choose date</label>
            <Input id="schedule-date" type="date" value={picked} onChange={(e) => { if (e.target.value) setPicked(e.target.value); }} className="h-11 w-full [color-scheme:dark]" />
          </div>
          <Button variant="outline" size="icon" aria-label="Previous day" onClick={() => setPicked(addDaysKey(picked, -1))}><ChevronLeft /></Button>
          <Button variant="outline" size="icon" aria-label="Next day" onClick={() => setPicked(addDaysKey(picked, 1))}><ChevronRight /></Button>
          <Button variant="outline" onClick={() => setPicked(today)}>Today</Button>
        </div>
        <p role="status" className="mt-3 text-sm text-muted-foreground">
          {view === "day" ? formatDateKey(picked) : `${formatDateKey(picked)} – ${formatDateKey(addDaysKey(picked, 6))}`} · IST
        </p>
        <p className="mt-1 text-xs text-muted-foreground">{view === "day" ? "Showing the selected day." : "Showing 7 days starting from your selected date."} Choose any past or future date.</p>
      </section>
      {isLoading ? (
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading your calendar…
        </div>
      ) : error ? (
        <EmptyState title="Couldn't load your calendar">{(error as Error).message}</EmptyState>
      ) : view === "day" ? (
        <div>
          <h2 className="mb-3 text-lg font-bold">{dayLabel(picked)} · {(data?.calls ?? []).length} calls</h2>
          {!data?.calls.length && !data?.others.length && <p className="mb-4 text-sm text-muted-foreground">No calendar events on this day.</p>}
          <DayTimeline
            dateKey={picked}
            calls={(data?.calls ?? []).filter((c) => istDateKey(c.start) === picked)}
            others={(data?.others ?? []).filter((o) => onDay(o, picked))}
            hours={settings?.hours ?? DEFAULT_HOURS}
            onSelect={(c) => {
              setView("list");
              setTimeout(() => document.getElementById(`call-${c.eventId}`)?.scrollIntoView({ block: "center" }), 50);
            }}
          />
        </div>
      ) : (
        <div className="space-y-10">
          {days.map((d) => {
            const calls = (data?.calls ?? []).filter((c) => istDateKey(c.start) === d);
            const others = (data?.others ?? []).filter((o) => onDay(o, d));
            return (
              <section key={d}>
                <h2 className="mb-3 flex items-baseline gap-2 text-lg font-bold">
                  {dayLabel(d)}
                  <span className="text-sm font-medium text-muted-foreground">
                    {d === today || d === addDaysKey(today, 1) || d === addDaysKey(today, -1) ? formatDateKey(d) + " · " : ""}
                    {calls.length} {calls.length === 1 ? "call" : "calls"}
                  </span>
                </h2>
                {calls.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No client calls booked.</p>
                ) : (
                  <div className="space-y-2">
                    {calls.map((c) => (
                      <CallRow key={c.eventId} call={c} actions={actions} />
                    ))}
                  </div>
                )}
                {others.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {others.map((o) => (
                      <a
                        key={o.id}
                        href={o.htmlLink ?? undefined}
                        target="_blank"
                        rel="noreferrer"
                        className="max-w-full truncate rounded-lg border border-dashed border-muted-foreground/40 bg-card px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground"
                      >
                        <span className="font-semibold">{o.allDay ? "All day" : formatTime12(o.start)}</span> · {o.title}
                      </a>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
      {actions.dialogs}
    </div>
  );
}
