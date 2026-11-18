import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import { getDayAvailability } from "@/lib/calendar.functions";
import { checkSlot, computeFreeSlots, formatTime12, istTimeKey, toIstIso } from "@/lib/coach-rules";
import { cn } from "@/lib/utils";

export function useDayAvailability(dateKey: string) {
  const fetchDay = useServerFn(getDayAvailability);
  return useQuery({
    queryKey: ["day", dateKey],
    queryFn: () => fetchDay({ data: { dateKey } }),
    enabled: /^\d{4}-\d{2}-\d{2}$/.test(dateKey),
  });
}

const STATUS_TEXT = {
  free: { label: "You're free", cls: "bg-success/15 text-success" },
  stretch: { label: "Free, but after your usual hours", cls: "bg-warning/25 text-warning-foreground" },
  busy: { label: "Clashes with another event", cls: "bg-destructive/15 text-destructive" },
  outside: { label: "Outside the hours you take calls", cls: "bg-destructive/15 text-destructive" },
} as const;

export function SlotPicker({
  dateKey,
  durationMin,
  time,
  onTimeChange,
}: {
  dateKey: string;
  durationMin: number;
  time: string;
  onTimeChange: (t: string) => void;
}) {
  const { data, isLoading, error } = useDayAvailability(dateKey);

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Checking your calendar…
      </div>
    );
  }
  if (error) return <p className="py-4 text-sm text-destructive">{(error as Error).message}</p>;
  if (!data) return null;

  const slots = computeFreeSlots(dateKey, data.busy, durationMin, data.hours);
  const status = time ? checkSlot(toIstIso(dateKey, time), durationMin, data.busy, data.hours) : null;

  return (
    <div className="space-y-4">
      <div>
        <p className="eyebrow mb-2">Open slots · {durationMin} min</p>
        {slots.length === 0 ? (
          <p className="text-sm text-muted-foreground">No open slots left on this day.</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {slots.map((s) => {
              const t = istTimeKey(s.start);
              return (
                <button
                  key={s.start}
                  type="button"
                  onClick={() => onTimeChange(t)}
                  className={cn(
                    "tabular rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-all",
                    t === time
                      ? "border-primary bg-primary text-primary-foreground"
                      : s.status === "stretch"
                        ? "border-warning/50 bg-warning/10 text-warning-foreground hover:border-warning"
                        : "border-border bg-card hover:border-primary",
                  )}
                >
                  {formatTime12(s.start)}
                </button>
              );
            })}
          </div>
        )}
      </div>
      {status && (
        <p className={cn("inline-flex rounded-md px-2.5 py-1 text-xs font-semibold", STATUS_TEXT[status].cls)}>
          {formatTime12(toIstIso(dateKey, time))} — {STATUS_TEXT[status].label}
        </p>
      )}
      {data.dayEvents.length > 0 && (
        <div>
          <p className="eyebrow mb-2">Already on this day</p>
          <ul className="max-h-48 space-y-1 overflow-auto pr-1 text-xs">
            {data.dayEvents.map((e) => (
              <li key={e.id + e.start} className="flex min-w-0 gap-2 text-muted-foreground">
                <span className="tabular w-16 shrink-0 font-semibold text-foreground">{formatTime12(e.start)}</span>
                <span className="truncate">{e.title}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
