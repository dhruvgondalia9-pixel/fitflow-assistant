import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { dailyCallReportText, type DailyCallReport as Report } from "@/lib/coach-rules";

export function DailyCallReport({ report }: { report: Report }) {
  const [copied, setCopied] = useState(false);
  const text = dailyCallReportText(report);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success("Daily report copied");
    } catch {
      toast.error("Couldn't copy the report. Please select and copy the text.");
    }
  }

  return (
    <section aria-labelledby="daily-report-heading" className="surface-card p-5">
      <p className="eyebrow">Daily call report</p>
      <h2 id="daily-report-heading" className="text-xl font-bold">Completed calls, ready to send</h2>
      <p className="mt-1 text-sm text-muted-foreground">Only today’s completed video and audio calls are included.</p>
      <pre aria-label="Daily call report text" className="mt-4 overflow-x-auto whitespace-pre-wrap rounded-lg border border-border/60 bg-background/50 p-4 font-mono text-sm leading-7 text-foreground">{text}</pre>
      <Button variant="energy" onClick={copy} className="mt-4 min-h-11 w-full sm:w-auto">
        {copied ? <Check /> : <Copy />}
        {copied ? "Copied" : "Copy daily report"}
      </Button>
    </section>
  );
}
