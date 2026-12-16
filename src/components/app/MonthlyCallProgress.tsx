import { Badge } from "@/components/ui/badge";
import { MONTHLY_CALL_GOAL } from "@/lib/coach-rules";
import { useMonthlyCallCounts } from "@/lib/use-calls";

export function MonthlyCallProgress({ clientId, ehrId }: { clientId: string | null; ehrId: string }) {
  const { data, isPending, isError } = useMonthlyCallCounts();
  if (isError) return <p className="mt-2 text-xs text-destructive">Monthly count unavailable · try Refresh</p>;
  if (isPending) return <p className="mt-2 text-xs text-muted-foreground">Loading monthly count…</p>;
  const key = clientId ?? (ehrId ? `ehr:${ehrId}` : null);
  if (!key) return <p className="mt-2 text-xs text-muted-foreground">Monthly count needs a client or EHR ID</p>;
  const count = data.counts[key] ?? { total: 0, video: 0, audio: 0, remaining: MONTHLY_CALL_GOAL };
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5" aria-label="Monthly call coverage">
      <Badge variant={count.remaining ? "outline" : "success"}>
        {count.total}/{MONTHLY_CALL_GOAL} done this month
      </Badge>
      <span className="text-xs font-medium text-muted-foreground">
        {count.remaining ? `${count.remaining} more needed` : "Monthly goal met"}
      </span>
      <span className="w-full text-xs text-muted-foreground">{count.video} video · {count.audio} audio · {data.month}</span>
    </div>
  );
}