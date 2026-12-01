import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { CalendarDays, List, Loader2 } from "lucide-react";
import { CallRow } from "@/components/app/CallRow";
import { DayTimeline } from "@/components/app/DayTimeline";
import { EmptyState, PageHeader } from "@/components/app/PageHeader";
import { useCallActions } from "@/components/app/CallActions";
import { Button } from "@/components/ui/button";
import type { OtherEventDTO } from "@/lib/calendar.functions";
import { DEFAULT_HOURS, addDaysKey, formatDateKey, formatTime12, istDateKey } from "@/lib/coach-rules";
import { settingsQuery } from "@/lib/queries";
import { useCalls } from "@/lib/use-calls";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/schedule")({
  head: () => ({
    meta: [
      { title: "Schedule — Elevate Coach Desk" },
      { name: "description", content: "Your client calls and other calendar events for the next 7 days." },
      { property: "og:title", content: "Schedule — Elevate Coach Desk" },
      { property: "og:description", content: "Your client calls and other calendar events for the next 7 days." },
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
  const { data, isLoading, error } = useCalls(today, 7);
  const { data: settings } = useQuery(settingsQuery);
  const actions = useCallActions();
  const days = Array.from({ length: 7 }, (_, i) => addDaysKey(today, i));
  const [view, setView] = useState<"list" | "day">("list");
  const [picked, setPicked] = useState(today);

  return (
    <div>
      <PageHeader eyebrow="Next 7 days" title="Schedule">
        <div className="flex rounded-lg border border-border bg-card p-0.5">
          <Button variant={view === "list" ? "default" : "ghost"} size="sm" onClick={() => setView("list")}>
            <List /> List
          </Button>
          <Button variant={view === "day" ? "default" : "ghost"} size="sm" onClick={() => setView("day")}>
            <CalendarDays /> Day view
          </Button>
        </div>
      </PageHeader>
      {isLoading ? (
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading your calendar…
        </div>
      ) : error ? (
        <EmptyState title="Couldn't load your calendar">{(error as Error).message}</EmptyState>
      ) : view === "day" ? (
        <div>
          <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
            {days.map((d, i) => {
              const n = (data?.calls ?? []).filter((c) => istDateKey(c.start) === d).length;
              return (
                <button
                  key={d}
                  onClick={() => setPicked(d)}
                  className={cn(
                    "shrink-0 rounded-xl border px-3 py-2 text-left",
                    picked === d ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-primary/50",
                  )}
                >
                  <span className="block text-xs font-semibold opacity-75">{i === 0 ? "Today" : i === 1 ? "Tomorrow" : formatDateKey(d).split(",")[0]}</span>
                  <span className="block text-sm font-bold">{formatDateKey(d).split(", ")[1]}</span>
                  <span className="block text-[11px] opacity-75">{n} calls</span>
                </button>
              );
            })}
          </div>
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
          {days.map((d, i) => {
            const calls = (data?.calls ?? []).filter((c) => istDateKey(c.start) === d);
            const others = (data?.others ?? []).filter((o) => onDay(o, d));
            return (
              <section key={d}>
                <h2 className="mb-3 flex items-baseline gap-2 text-lg font-bold">
                  {i === 0 ? "Today" : i === 1 ? "Tomorrow" : formatDateKey(d)}
                  <span className="text-sm font-medium text-muted-foreground">
                    {i < 2 ? formatDateKey(d) + " · " : ""}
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
