import { useEffect, useState } from "react";
import type { CallDTO, OtherEventDTO } from "@/lib/calendar.functions";
import { CALL_TYPES, formatTime12, istDateKey, istMinutesOfDay, type WorkingHours } from "@/lib/coach-rules";
import { cn } from "@/lib/utils";

const HOUR_PX = 96;

type Block = {
  key: string;
  startMin: number;
  endMin: number;
  call?: CallDTO;
  other?: OtherEventDTO;
  lane: number;
  lanes: number;
};

/** Greedy lane layout so overlapping events sit side by side, like Google Calendar. */
function layout(items: Omit<Block, "lane" | "lanes">[]): Block[] {
  const sorted = [...items].sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);
  const out: Block[] = [];
  let cluster: Block[] = [];
  let clusterEnd = -1;
  const flush = () => {
    const lanes = Math.max(1, ...cluster.map((b) => b.lane + 1));
    for (const b of cluster) b.lanes = lanes;
    out.push(...cluster);
    cluster = [];
  };
  for (const item of sorted) {
    if (cluster.length && item.startMin >= clusterEnd) flush();
    const laneEnds: number[] = [];
    for (const b of cluster) laneEnds[b.lane] = Math.max(laneEnds[b.lane] ?? -1, b.endMin);
    let lane = laneEnds.findIndex((end) => end <= item.startMin);
    if (lane === -1) lane = laneEnds.length;
    cluster.push({ ...item, lane, lanes: 1 });
    clusterEnd = Math.max(clusterEnd, item.endMin);
  }
  if (cluster.length) flush();
  return out;
}

const TYPE_STYLE = {
  ob: "border-call-ob bg-call-ob/15",
  demo: "border-call-demo bg-call-demo/15",
  weekly: "border-call-weekly bg-call-weekly/15",
} as const;

const TYPE_DOT = { ob: "bg-call-ob", demo: "bg-call-demo", weekly: "bg-call-weekly" } as const;

export function DayTimeline({
  dateKey,
  calls,
  others,
  hours,
  onSelect,
}: {
  dateKey: string;
  calls: CallDTO[];
  others: OtherEventDTO[];
  hours: WorkingHours;
  onSelect?: (call: CallDTO) => void;
}) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  const dayStart = new Date(`${dateKey}T00:00:00+05:30`).getTime();
  const minsInDay = (iso: string) => Math.max(0, Math.min(24 * 60, Math.round((new Date(iso).getTime() - dayStart) / 60_000)));

  const timed = others.filter((o) => !o.allDay);
  const allDay = others.filter((o) => o.allDay);
  const items = [
    ...calls.map((c) => ({ key: c.eventId, startMin: minsInDay(c.start), endMin: minsInDay(c.end), call: c })),
    ...timed.map((o) => ({ key: o.id, startMin: minsInDay(o.start), endMin: minsInDay(o.end), other: o })),
  ].filter((b) => b.endMin > b.startMin);

  const firstHour = Math.min(hours.startHour - 1, ...items.map((b) => Math.floor(b.startMin / 60)));
  const lastHour = Math.max(hours.stretchEndHour, ...items.map((b) => Math.ceil(b.endMin / 60)));
  const fromH = Math.max(0, firstHour);
  const toH = Math.min(24, lastHour);
  const rangeStart = fromH * 60;
  const ppm = HOUR_PX / 60;
  const height = (toH - fromH) * HOUR_PX;
  const blocks = layout(items);

  const isToday = now && istDateKey(now) === dateKey;
  const nowMin = now ? istMinutesOfDay(now) : 0;
  const showNow = isToday && nowMin >= rangeStart && nowMin <= toH * 60;

  return (
    <div className="surface-card overflow-hidden">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-border px-4 py-3 text-[11px] font-medium text-muted-foreground">
        {(["ob", "demo", "weekly"] as const).map((t) => (
          <span key={t} className="flex items-center gap-1.5">
            <span className={cn("size-2 rounded-full", TYPE_DOT[t])} /> {CALL_TYPES[t].short}
          </span>
        ))}
        <span className="flex items-center gap-1.5">
          <span className="missed-stripes size-2 rounded-full" /> Not done
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-full border border-dashed border-muted-foreground" /> Other events
        </span>
      </div>

      {allDay.length > 0 && (
        <div className="flex flex-wrap gap-1.5 border-b border-border bg-muted/40 px-4 py-2">
          {allDay.map((o) => (
            <a
              key={o.id}
              href={o.htmlLink ?? undefined}
              target="_blank"
              rel="noreferrer"
              className="truncate rounded-md bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground"
            >
              All day · {o.title}
            </a>
          ))}
        </div>
      )}

      <div className="relative flex" style={{ height }}>
        <div className="relative w-14 shrink-0 border-r border-border">
          {Array.from({ length: toH - fromH }, (_, i) => (
            <span
              key={i}
              className="tabular absolute right-2 -translate-y-1/2 text-[10px] font-semibold text-muted-foreground"
              style={{ top: i * HOUR_PX }}
            >
              {i === 0 ? "" : formatHour(fromH + i)}
            </span>
          ))}
        </div>
        <div className="relative flex-1">
          {/* off-hours shading */}
          <div className="absolute inset-x-0 top-0 bg-muted/50" style={{ height: Math.max(0, (hours.startHour - fromH) * HOUR_PX) }} />
          <div
            className="absolute inset-x-0 bg-muted/25"
            style={{ top: (hours.endHour - fromH) * HOUR_PX, height: Math.max(0, (hours.stretchEndHour - hours.endHour) * HOUR_PX) }}
          />
          <div
            className="absolute inset-x-0 bottom-0 bg-muted/50"
            style={{ top: Math.min(height, (hours.stretchEndHour - fromH) * HOUR_PX) }}
          />
          {Array.from({ length: toH - fromH }, (_, i) => (
            <div key={i} className="absolute inset-x-0 border-t border-border/70" style={{ top: i * HOUR_PX }} />
          ))}

          {blocks.map((b) => {
            const top = (b.startMin - rangeStart) * ppm;
            const h = Math.max(20, (b.endMin - b.startMin) * ppm - 2);
            const width = `calc(${100 / b.lanes}% - 6px)`;
            const left = `calc(${(100 / b.lanes) * b.lane}% + 3px)`;
            const compact = h < 40;
            if (b.call) {
              const c = b.call;
              return (
                <button
                  key={b.key}
                  type="button"
                  onClick={() => onSelect?.(c)}
                  className={cn(
                    "absolute overflow-hidden rounded-md border-l-4 px-2 text-left shadow-sm transition-transform hover:z-10 hover:scale-[1.01]",
                    compact ? "flex items-center gap-1.5 py-0" : "py-1",
                    c.status === "missed" ? "missed-stripes border-missed-ink/50 text-missed-ink" : TYPE_STYLE[c.type],
                    c.status === "done" && "opacity-55",
                    c.status === "live" && "ring-2 ring-accent",
                  )}
                  style={{ top, height: h, width, left }}
                  title={`${c.clientName} · ${formatTime12(c.start)}`}
                >
                  <span className={cn("block truncate text-xs font-bold", compact && "shrink")}>{c.clientName}</span>
                  <span className={cn("block truncate text-[10px] font-medium", c.status === "missed" ? "opacity-100" : "opacity-80")}>
                    {formatTime12(c.start)} · {CALL_TYPES[c.type].short}
                    {c.status === "missed" ? " · not done" : ""}
                  </span>
                </button>
              );
            }
            const o = b.other!;
            return (
              <a
                key={b.key}
                href={o.htmlLink ?? undefined}
                target="_blank"
                rel="noreferrer"
                className={cn(
                  "absolute overflow-hidden rounded-md border border-dashed border-muted-foreground/50 bg-card/90 px-2 text-left text-muted-foreground",
                  compact ? "flex items-center gap-1.5 py-0" : "py-1",
                )}
                style={{ top, height: h, width, left }}
                title={o.title}
              >
                <span className="block truncate text-xs font-semibold text-foreground/80">{o.title}</span>
                <span className="block truncate text-[10px]">{formatTime12(o.start)}</span>
              </a>
            );
          })}

          {showNow && (
            <div className="pointer-events-none absolute inset-x-0 z-20" style={{ top: (nowMin - rangeStart) * ppm }}>
              <div className="relative h-0.5 bg-destructive">
                <span className="absolute -left-1.5 -top-[5px] size-3 rounded-full bg-destructive" />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function formatHour(h: number) {
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12} ${suffix}`;
}
