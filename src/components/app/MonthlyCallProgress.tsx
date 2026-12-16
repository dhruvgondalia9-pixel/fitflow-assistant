import { MONTHLY_CALL_GOAL } from "@/lib/coach-rules";
import { useMonthlyCallCounts } from "@/lib/use-calls";
import { cn } from "@/lib/utils";

export function MonthlyCallProgress({ clientId, ehrId }: { clientId: string | null; ehrId: string }) {
  const { data, isPending, isError } = useMonthlyCallCounts();
  if (isError) return <p className="mt-3 text-sm text-destructive">Monthly count unavailable · try Refresh</p>;
  if (isPending) return <p className="mt-3 text-sm text-muted-foreground">Loading monthly count…</p>;
  const key = clientId ?? (ehrId ? `ehr:${ehrId}` : null);
  if (!key) return <p className="mt-3 text-sm text-muted-foreground">Monthly count needs a client or EHR ID</p>;
  const count = data.counts[key] ?? { total: 0, video: 0, audio: 0, remaining: MONTHLY_CALL_GOAL };
  const [year, monthNumber] = data.month.split("-");
  const monthLabel = year && monthNumber ? new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(Number(year), Number(monthNumber) - 1, 1))) : data.month;
  return (
    <div className="mt-3 space-y-2" aria-label="Monthly call coverage">
      <p className={cn(
        "rounded-xl border px-3 py-2.5 text-sm font-semibold leading-relaxed",
        count.total === 0 ? "border-warning/35 bg-warning/10 text-warning-foreground"
          : count.remaining ? "border-primary/25 bg-primary/10 text-foreground"
          : "border-success bg-success text-success-foreground",
      )}>
        {count.total === 0
          ? `⚠️ Priority: 0/${MONTHLY_CALL_GOAL} calls this month`
          : count.remaining
            ? `⏳ In progress: ${count.total}/${MONTHLY_CALL_GOAL} calls done (${count.remaining} left)`
            : `✅ Monthly goal met: ${count.total}/${MONTHLY_CALL_GOAL} done`}
      </p>
      <p className="text-sm font-medium text-muted-foreground">{count.video} video · {count.audio} audio · {monthLabel}</p>
    </div>
  );
}