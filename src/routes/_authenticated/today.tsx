import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { BellRing, CalendarPlus, Loader2, MessageSquareText, RefreshCw } from "lucide-react";
import { CallRow } from "@/components/app/CallRow";
import { EmptyState, PageHeader } from "@/components/app/PageHeader";
import { useCallActions } from "@/components/app/CallActions";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { addDaysKey, formatDateKey, formatTime12, istDateKey } from "@/lib/coach-rules";
import { settingsQuery } from "@/lib/queries";
import { useCalls } from "@/lib/use-calls";

export const Route = createFileRoute("/_authenticated/today")({
  head: () => ({
    meta: [
      { title: "Today — Elevate Coach Desk" },
      { name: "description", content: "Today's client calls and morning reminders." },
      { property: "og:title", content: "Today — Elevate Coach Desk" },
      { property: "og:description", content: "Today's client calls and morning reminders." },
    ],
  }),
  component: TodayPage,
});

function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date()));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function TodayPage() {
  const today = istDateKey();
  const { data: settings } = useQuery(settingsQuery);
  const { data, isLoading, error, refetch, isFetching } = useCalls(today, 2);
  const { openMessage, reschedule, dialogs } = useCallActions();

  const tomorrow = addDaysKey(today, 1);
  const todays = (data?.calls ?? []).filter((c) => istDateKey(c.start) === today);
  const tomorrows = (data?.calls ?? []).filter((c) => istDateKey(c.start) === tomorrow);
  const sent = todays.filter((c) => c.sentKinds.includes("reminder")).length;
  const next = todays.find((c) => new Date(c.end).getTime() > Date.now());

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

      <div className="mb-8 grid gap-4 md:grid-cols-3">
        <div className="surface-card bg-primary p-5 text-primary-foreground md:col-span-1">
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
        <Link to="/assistant" className="surface-card group p-5 transition-shadow hover:shadow-[var(--shadow-lift)]">
          <p className="eyebrow flex items-center gap-1.5">
            <MessageSquareText className="size-3.5" /> Client asking for a time?
          </p>
          <p className="mt-2 font-display text-lg font-bold leading-snug">Paste their message — see if you're free in seconds.</p>
          <p className="mt-2 text-sm font-semibold text-primary group-hover:underline">Read a message →</p>
        </Link>
      </div>

      <section>
        <h2 className="mb-3 text-xl font-bold">Today's calls</h2>
        {isLoading ? (
          <div className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Loading your calendar…
          </div>
        ) : error ? (
          <EmptyState title="Couldn't load your calendar">{(error as Error).message}</EmptyState>
        ) : todays.length === 0 ? (
          <EmptyState title="No client calls today">Enjoy the breather — or book someone in.</EmptyState>
        ) : (
          <div className="space-y-3">
            {todays.map((c) => (
              <CallRow key={c.eventId} call={c} primaryAction="reminder" onPrimary={() => openMessage(c, "reminder")} onReschedule={() => reschedule(c)} />
            ))}
          </div>
        )}
      </section>

      {tomorrows.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 text-xl font-bold">
            Tomorrow <span className="text-base font-medium text-muted-foreground">· {tomorrows.length} calls</span>
          </h2>
          <div className="space-y-3">
            {tomorrows.map((c) => (
              <CallRow key={c.eventId} call={c} primaryAction="confirm" onPrimary={() => openMessage(c, "confirm")} onReschedule={() => reschedule(c)} />
            ))}
          </div>
        </section>
      )}
      {dialogs}
    </div>
  );
}
