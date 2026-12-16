import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BellRing, CalendarPlus, CircleSlash, Loader2, RefreshCw } from "lucide-react";
import { CallRow } from "@/components/app/CallRow";
import { MorningBrief } from "@/components/app/MorningBrief";
import { TextTasks } from "@/components/app/TextTasks";
import { DaySummary } from "@/components/app/DaySummary";
import { DayTimeline } from "@/components/app/DayTimeline";
import { EmptyState, PageHeader } from "@/components/app/PageHeader";
import { useCallActions } from "@/components/app/CallActions";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type { CallDTO } from "@/lib/calendar.functions";
import { DEFAULT_HOURS, addDaysKey, callStatus, formatDateKey, formatTime12, istDateKey, priorityCalls, summarizeDay } from "@/lib/coach-rules";
import { activityQuery, settingsQuery } from "@/lib/queries";
import { useCalls, useMissedCalls, useMonthlyCallCounts } from "@/lib/use-calls";

export const Route = createFileRoute("/_authenticated/today")({
  head: () => ({
    meta: [
      { title: "Today — Elevate Coach Desk" },
      { name: "description", content: "Today's client calls, day view, reminders and calls that need a new slot." },
      { property: "og:title", content: "Today — Elevate Coach Desk" },
      { property: "og:description", content: "Today's client calls, day view, reminders and calls that need a new slot." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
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
  (el.firstElementChild as HTMLElement | null)?.animate([{ boxShadow: "0 0 0 4px var(--color-accent)" }, { boxShadow: "0 0 0 0 transparent" }], { duration: 1400 });
}

function TodayPage() {
  const [now, setNow] = useState(new Date());
  useEffect(() => { const timer = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(timer); }, []);
  const today = istDateKey(now);
  const { data: settings } = useQuery(settingsQuery);
  const { data, isLoading, error, refetch, isFetching } = useCalls(today, 2);
  const { data: missedData } = useMissedCalls();
  const monthly = useMonthlyCallCounts();
  const { data: activity = [] } = useQuery(activityQuery(today));
  const actions = useCallActions();

  const tomorrow = addDaysKey(today, 1);
  const calls = (data?.calls ?? []).map((call) => ({ ...call, status: callStatus({ ...call, marked: call.status === "done" ? "done" : null }, now) }));
  const todays = calls.filter((c) => istDateKey(c.start) === today);
  const tomorrows = (data?.calls ?? []).filter((c) => istDateKey(c.start) === tomorrow);
  const othersToday = (data?.others ?? []).filter(
    (o) => istDateKey(o.start) === today || (o.allDay && o.start <= new Date(`${today}T12:00:00+05:30`).toISOString() && o.end > new Date(`${today}T12:00:00+05:30`).toISOString()),
  );
  const pendingCount = (missedData?.calls ?? []).length;
  const sent = todays.filter((c) => c.sentKinds.includes("reminder")).length;
  const next = todays.find((c) => c.status === "upcoming" || c.status === "live");
  const focus = priorityCalls(calls, now);
  const focused = focus.current ? [{ label: "Current call", call: focus.current }, { label: "Next call", call: focus.next }] : [{ label: "Next call", call: focus.next }, { label: "After that", call: focus.following }];
  const summary = summarizeDay(todays, activity);

  return (
    <div>
      <PageHeader eyebrow={formatDateKey(today)} title={`${greeting()}, ${settings?.coachFirstName ?? "coach"}`}>
        <Button variant="outline" size="sm" onClick={() => { void refetch(); void monthly.refetch(); }} disabled={isFetching}>
          <RefreshCw className={isFetching ? "animate-spin" : ""} /> Refresh
        </Button>
        <Button asChild variant="energy" size="sm">
          <Link to="/book">
            <CalendarPlus /> Book a call
          </Link>
        </Button>
      </PageHeader>

      <MorningBrief calls={todays} texts={(data?.texts ?? []).filter((t) => istDateKey(t.start) === today)} counts={monthly.isError ? undefined : monthly.data?.counts} loading={isLoading || !!error} actions={actions} />

      <section aria-label="Current and next calls" className="mb-6 grid gap-4 xl:grid-cols-2">
        {isLoading ? <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading upcoming calls…</p> : error ? <p className="text-destructive">Couldn't load upcoming calls. Try Refresh.</p> : focused.map(({ label, call }) => (
          <div key={label} className="min-w-0">
            <h2 className="mb-2 text-base font-bold">{label}</h2>
            {call ? <CallRow call={call} actions={actions} focused /> : <p className="py-4 text-sm text-muted-foreground">No further call planned in the next two days.</p>}
          </div>
        ))}
      </section>

      <p className="mb-4 text-sm text-muted-foreground">
        Monthly goal: 3 completed calls per client. Prioritize clients below 3; blue/default video and sage audio calls count after they end. Yellow calls don't count.
      </p>

      <TextTasks tasks={(data?.texts ?? []).filter((t) => istDateKey(t.start) === today)} />

      <div className="mb-8 grid gap-4 sm:grid-cols-3">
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
        <Link to="/reschedule" className="surface-card block p-5 transition-shadow hover:shadow-[var(--shadow-lift)]">
          <p className="eyebrow flex items-center gap-1.5">
            <CircleSlash className="size-3.5" /> Needs a new slot
          </p>
          <p className="mt-1 font-display text-3xl font-bold text-missed-foreground">
            {pendingCount}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">Yellow calls · open the list →</p>
        </Link>
      </div>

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
