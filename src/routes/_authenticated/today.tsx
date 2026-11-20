import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { BellRing, CalendarPlus, CircleSlash, Loader2, MessageSquareText, RefreshCw } from "lucide-react";
import { CallRow } from "@/components/app/CallRow";
import { DaySummary } from "@/components/app/DaySummary";
import { DayTimeline } from "@/components/app/DayTimeline";
import { EmptyState, PageHeader } from "@/components/app/PageHeader";
import { useCallActions } from "@/components/app/CallActions";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type { CallDTO } from "@/lib/calendar.functions";
import { DEFAULT_HOURS, addDaysKey, formatDateKey, formatTime12, istDateKey, summarizeDay } from "@/lib/coach-rules";
import { activityQuery, settingsQuery } from "@/lib/queries";
import { useCalls, useMissedCalls } from "@/lib/use-calls";

export const Route = createFileRoute("/_authenticated/today")({
  head: () => ({
    meta: [
      { title: "Today — Elevate Coach Desk" },
      { name: "description", content: "Today's client calls, day view, reminders and calls that need a new slot." },
      { property: "og:title", content: "Today — Elevate Coach Desk" },
      { property: "og:description", content: "Today's client calls, day view, reminders and calls that need a new slot." },
    ],
  }),
  component: TodayPage,
});

function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date()));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function flash(call: CallDTO) {
  const el = document.getElementById(`call-${call.eventId}`);
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.animate([{ boxShadow: "0 0 0 4px var(--color-accent)" }, { boxShadow: "0 0 0 0 transparent" }], { duration: 1400 });
}

function TodayPage() {
  const today = istDateKey();
  const { data: settings } = useQuery(settingsQuery);
  const { data, isLoading, error, refetch, isFetching } = useCalls(today, 2);
  const { data: missedData } = useMissedCalls();
  const { data: activity = [] } = useQuery(activityQuery(today));
  const actions = useCallActions();

  const tomorrow = addDaysKey(today, 1);
  const todays = (data?.calls ?? []).filter((c) => istDateKey(c.start) === today);
  const tomorrows = (data?.calls ?? []).filter((c) => istDateKey(c.start) === tomorrow);
  const othersToday = (data?.others ?? []).filter(
    (o) => istDateKey(o.start) === today || (o.allDay && o.start <= new Date(`${today}T12:00:00+05:30`).toISOString() && o.end > new Date(`${today}T12:00:00+05:30`).toISOString()),
  );
  const pending = (missedData?.calls ?? []).filter((c) => istDateKey(c.start) !== today || !todays.some((t) => t.eventId === c.eventId));
  const missedToday = todays.filter((c) => c.status === "missed");
  const sent = todays.filter((c) => c.sentKinds.includes("reminder")).length;
  const next = todays.find((c) => c.status === "upcoming" || c.status === "live");
  const summary = summarizeDay(todays, activity);

  return (
    <div>
      <PageHeader eyebrow={formatDateKey(today)} title={`${greeting()}, ${settings?.coachFirstName ?? "coach"}`}>
        <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={isFetching ? "animate-spin" : ""} /> Refresh
        </Button>
        <Button asChild variant="energy" size="sm">
          <Link to="/book">
            <CalendarPlus /> Book a call
          </Link>
        </Button>
      </PageHeader>

      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="surface-card bg-primary p-5 text-primary-foreground">
          <p className="eyebrow !text-primary-foreground/60">Calls today</p>
          <p className="mt-1 font-display text-5xl font-extrabold">{isLoading ? "–" : todays.length}</p>
          <p className="mt-2 text-sm text-primary-foreground/75">
            {next ? `Next: ${next.clientName} at ${formatTime12(next.start)}` : "No more calls today"}
          </p>
        </div>
        <div className="surface-card p-5">
          <p className="eyebrow flex items-center gap-1.5">
            <BellRing className="size-3.5" /> Morning reminders
          </p>
          <p className="mt-1 font-display text-3xl font-bold">
            {sent}
            <span className="text-muted-foreground">/{todays.length}</span>
          </p>
          <Progress value={todays.length ? (sent / todays.length) * 100 : 0} className="mt-3 h-2" />
          <p className="mt-2 text-xs text-muted-foreground">Best sent around 9:00 AM</p>
        </div>
        <a href="#pending" className="surface-card block p-5 transition-shadow hover:shadow-[var(--shadow-lift)]">
          <p className="eyebrow flex items-center gap-1.5">
            <CircleSlash className="size-3.5" /> Needs a new slot
          </p>
          <p className="mt-1 font-display text-3xl font-bold text-missed-foreground">
            {(missedData?.calls ?? []).length}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">Yellow calls from the last 2 weeks</p>
        </a>
        <Link to="/assistant" className="surface-card group p-5 transition-shadow hover:shadow-[var(--shadow-lift)]">
          <p className="eyebrow flex items-center gap-1.5">
            <MessageSquareText className="size-3.5" /> Client asking for a time?
          </p>
          <p className="mt-2 font-display text-base font-bold leading-snug">Paste their message — see if you're free.</p>
          <p className="mt-2 text-sm font-semibold text-primary group-hover:underline">Read a message →</p>
        </Link>
      </div>

      {(pending.length > 0 || missedToday.length > 0) && (
        <section id="pending" className="mb-10 scroll-mt-20 rounded-2xl border-2 border-missed bg-missed/20 p-4 sm:p-5">
          <h2 className="text-xl font-bold">Calls waiting for a new slot</h2>
          <p className="mb-4 text-sm text-missed-foreground">
            These are banana yellow in your Google Calendar. Send the “didn't join” message, then reschedule — the yellow clears once
            it has a new time.
          </p>
          <div className="space-y-2">
            {[...missedToday, ...pending].map((c) => (
              <CallRow key={c.eventId} call={c} actions={actions} showDate />
            ))}
          </div>
        </section>
      )}

      {isLoading ? (
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading your calendar…
        </div>
      ) : error ? (
        <EmptyState title="Couldn't load your calendar">{(error as Error).message}</EmptyState>
      ) : (
        <div className="grid grid-cols-1 gap-6 [&>*]:min-w-0 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="lg:sticky lg:top-6 lg:self-start">
            <h2 className="mb-3 text-xl font-bold">Your day</h2>
            <DayTimeline
              dateKey={today}
              calls={todays}
              others={othersToday}
              hours={settings?.hours ?? DEFAULT_HOURS}
              onSelect={flash}
            />
          </div>
          <div className="space-y-8">
            <section>
              <h2 className="mb-3 text-xl font-bold">
                Today's calls{" "}
                {othersToday.length > 0 && (
                  <span className="text-sm font-medium text-muted-foreground">
                    · plus {othersToday.length} other {othersToday.length === 1 ? "event" : "events"} on your calendar
                  </span>
                )}
              </h2>
              {todays.length === 0 ? (
                <EmptyState title="No client calls today">Enjoy the breather — or book someone in.</EmptyState>
              ) : (
                <div className="space-y-3">
                  {todays.map((c) => (
                    <CallRow key={c.eventId} call={c} actions={actions} />
                  ))}
                </div>
              )}
            </section>
            <DaySummary dateKey={today} summary={summary} />
          </div>
        </div>
      )}

      {tomorrows.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 text-xl font-bold">
            Tomorrow <span className="text-base font-medium text-muted-foreground">· {tomorrows.length} calls</span>
          </h2>
          <div className="space-y-3">
            {tomorrows.map((c) => (
              <CallRow key={c.eventId} call={c} actions={actions} />
            ))}
          </div>
        </section>
      )}
      {actions.dialogs}
    </div>
  );
}
