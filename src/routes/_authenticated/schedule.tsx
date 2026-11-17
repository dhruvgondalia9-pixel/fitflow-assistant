import { createFileRoute } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { CallRow } from "@/components/app/CallRow";
import { EmptyState, PageHeader } from "@/components/app/PageHeader";
import { useCallActions } from "@/components/app/CallActions";
import { addDaysKey, formatDateKey, istDateKey } from "@/lib/coach-rules";
import { useCalls } from "@/lib/use-calls";

export const Route = createFileRoute("/_authenticated/schedule")({
  head: () => ({
    meta: [
      { title: "Schedule — Elevate Coach Desk" },
      { name: "description", content: "Your client calls for the next 7 days." },
      { property: "og:title", content: "Schedule — Elevate Coach Desk" },
      { property: "og:description", content: "Your client calls for the next 7 days." },
    ],
  }),
  component: SchedulePage,
});

function SchedulePage() {
  const today = istDateKey();
  const { data, isLoading, error } = useCalls(today, 7);
  const { openMessage, reschedule, dialogs } = useCallActions();
  const days = Array.from({ length: 7 }, (_, i) => addDaysKey(today, i));

  return (
    <div>
      <PageHeader eyebrow="Next 7 days" title="Schedule" />
      {isLoading ? (
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading your calendar…
        </div>
      ) : error ? (
        <EmptyState title="Couldn't load your calendar">{(error as Error).message}</EmptyState>
      ) : (
        <div className="space-y-10">
          {days.map((d, i) => {
            const calls = (data?.calls ?? []).filter((c) => istDateKey(c.start) === d);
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
                  <p className="text-sm text-muted-foreground">Nothing booked.</p>
                ) : (
                  <div className="space-y-2">
                    {calls.map((c) => (
                      <CallRow
                        key={c.eventId}
                        call={c}
                        primaryAction={i === 0 ? "reminder" : "confirm"}
                        onPrimary={() => openMessage(c, i === 0 ? "reminder" : "confirm")}
                        onReschedule={() => reschedule(c)}
                      />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
      {dialogs}
    </div>
  );
}
