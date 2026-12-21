import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { CALL_TYPES, dailyCallReportText, formatDateKey, type CallType, type DailyCallReport, type DaySummary as Summary } from "@/lib/coach-rules";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const TYPE_BAR: Record<CallType, string> = { ob: "bg-call-ob", demo: "bg-call-demo", weekly: "bg-call-weekly" };

export function DaySummary({ dateKey, summary, report }: { dateKey: string; summary: Summary; report: DailyCallReport }) {
  const s = summary;
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const tiles = [
    { label: "Done", value: s.done, className: "text-success" },
    { label: "Not done", value: s.missed, className: "text-missed-foreground", bg: "bg-missed/30" },
    { label: "Audio completed", value: s.audioDone, className: "text-success", bg: "bg-success/10" },
    { label: "Still to come", value: s.upcoming + s.live, className: "text-foreground" },
  ];
  const maxType = Math.max(1, ...Object.values(s.byType));

  async function copy() {
    try {
      await navigator.clipboard.writeText(dailyCallReportText(report));
      setCopied(true);
      toast.success("Daily report copied");
    } catch {
      toast.error("Couldn't copy the daily report");
    }
  }

  return (
    <section className="surface-card p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <p className="eyebrow">Day summary</p>
          <h2 className="text-xl font-bold">
            {s.total} {s.total === 1 ? "call" : "calls"} on {formatDateKey(dateKey)}
          </h2>
        </div>
        <Button variant="ghost" size="sm" onClick={copy}>
          {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className={cn("rounded-lg bg-muted/60 p-3", t.bg)}>
            <p className={cn("font-display text-3xl font-extrabold tabular", t.className)}>{t.value}</p>
            <p className="text-xs font-medium text-muted-foreground">{t.label}</p>
          </div>
        ))}
      </div>
      <div className="mt-5 space-y-2">
        {(["ob", "demo", "weekly"] as const).map((t) => (
          <div key={t} className="flex items-center gap-3 text-sm">
            <span className="w-28 shrink-0 font-medium">{t === "ob" ? "OB assessment" : CALL_TYPES[t].short}</span>
            <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
              <div className={cn("h-full rounded-full", TYPE_BAR[t])} style={{ width: `${(s.byType[t] / maxType) * 100}%` }} />
            </div>
            <span className="tabular w-6 text-right font-bold">{s.byType[t]}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
