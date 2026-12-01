import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { CallRow } from "@/components/app/CallRow";
import { EmptyState, PageHeader } from "@/components/app/PageHeader";
import { useCallActions } from "@/components/app/CallActions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CALL_TYPES, formatDateKey, istDateKey, type CallType } from "@/lib/coach-rules";
import { useMissedCalls } from "@/lib/use-calls";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/reschedule")({
  head: () => ({
    meta: [
      { title: "To reschedule — Elevate Coach Desk" },
      { name: "description", content: "Calls marked banana yellow (not done) that still need a new slot." },
      { property: "og:title", content: "To reschedule — Elevate Coach Desk" },
      { property: "og:description", content: "Calls marked banana yellow (not done) that still need a new slot." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ReschedulePage,
});

function ReschedulePage() {
  const { data, isLoading, error, refetch, isFetching } = useMissedCalls();
  const actions = useCallActions();
  const [q, setQ] = useState("");
  const [type, setType] = useState<CallType | "all">("all");

  const calls = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (data?.calls ?? []).filter(
      (c) => (type === "all" || c.type === type) && (!s || c.clientName.toLowerCase().includes(s) || c.ehrId.includes(s)),
    );
  }, [data, q, type]);
  const days = [...new Set(calls.map((c) => istDateKey(c.start)))];
  const today = istDateKey();

  return (
    <div>
      <PageHeader eyebrow="Banana yellow in your calendar · last 2 weeks" title="To reschedule">
        <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={isFetching ? "animate-spin" : ""} /> Refresh
        </Button>
      </PageHeader>
      <p className="mb-5 max-w-2xl text-sm text-muted-foreground">
        Send the “didn't join” message, then reschedule — the yellow clears in Google Calendar once the call has a new time. If a
        call was already sorted out, open ⋯ and remove the yellow mark.
      </p>

      <div className="mb-5 flex flex-col gap-3 sm:flex-row">
        <Input placeholder="Search name or EHR ID…" value={q} onChange={(e) => setQ(e.target.value)} className="sm:max-w-xs" />
        <div className="flex flex-wrap gap-1.5">
          {(["all", "ob", "demo", "weekly"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setType(t)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-semibold",
                type === t ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-primary/50",
              )}
            >
              {t === "all" ? `All (${data?.calls.length ?? 0})` : CALL_TYPES[t].short}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading your calendar…
        </div>
      ) : error ? (
        <EmptyState title="Couldn't load your calendar">{(error as Error).message}</EmptyState>
      ) : calls.length === 0 ? (
        <EmptyState title="Nothing waiting">No yellow calls — every missed call has a new slot. 🎉</EmptyState>
      ) : (
        <div className="space-y-8">
          {days.map((d) => {
            const list = calls.filter((c) => istDateKey(c.start) === d);
            return (
              <section key={d}>
                <h2 className="mb-2 flex items-baseline gap-2 text-lg font-bold">
                  {d === today ? "Today" : formatDateKey(d)}
                  <span className="text-sm font-medium text-muted-foreground">· {list.length}</span>
                </h2>
                <div className="space-y-2">
                  {list.map((c) => (
                    <CallRow key={c.eventId} call={c} actions={actions} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
      {actions.dialogs}
    </div>
  );
}
