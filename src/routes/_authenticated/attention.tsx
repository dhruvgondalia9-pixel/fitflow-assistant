import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BellOff, CalendarPlus, ChevronDown, Loader2, RotateCcw, Send } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, PageHeader } from "@/components/app/PageHeader";
import { WhatsAppDialog, type WhatsAppDraft } from "@/components/app/WhatsAppDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { getAttentionSignals } from "@/lib/calendar.functions";
import { addDaysKey, attentionFlags, istDateKey, nextCallTypeForStage, toIstIso, type AttentionReason } from "@/lib/coach-rules";
import { buildMessage } from "@/lib/messages";
import { clientsQuery, settingsQuery, type Client } from "@/lib/queries";
import { cn } from "@/lib/utils";

type Tab = "all" | AttentionReason;
const TABS: { value: Tab; label: string }[] = [
  { value: "all", label: "All" },
  { value: "no_call", label: "No upcoming call" },
  { value: "missed", label: "Missed & unscheduled" },
  { value: "overdue", label: "Overdue (>8 days)" },
  { value: "unr_stalled", label: "Stalled UNR" },
];
const REASON_VARIANT: Record<AttentionReason, "muted" | "warning" | "destructive" | "secondary"> = {
  no_call: "muted",
  missed: "warning",
  overdue: "destructive",
  unr_stalled: "secondary",
};

export const Route = createFileRoute("/_authenticated/attention")({
  validateSearch: (s: Record<string, unknown>): { tab?: string | undefined; q?: string | undefined } => ({
    tab: typeof s["tab"] === "string" ? s["tab"] : undefined,
    q: typeof s["q"] === "string" ? s["q"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Needs attention — Elevate Coach Desk" },
      { name: "description", content: "Clients with no call booked, missed calls, overdue check-ins and stalled UNR follow-ups." },
    ],
  }),
  component: AttentionPage,
});

function useAttention() {
  const fetchSignals = useServerFn(getAttentionSignals);
  const clients = useQuery(clientsQuery);
  const signals = useQuery({ queryKey: ["attention-signals"], queryFn: () => fetchSignals(), staleTime: 5 * 60_000 });
  const touches = useQuery({
    queryKey: ["attention-touches"],
    queryFn: async () => {
      const { data, error } = await supabase.from("message_log").select("client_id, created_at")
        .not("client_id", "is", null).gte("created_at", toIstIso(addDaysKey(istDateKey(), -30), "00:00"));
      if (error) throw new Error(error.message);
      const last: Record<string, string> = {};
      for (const r of data ?? []) if (r.client_id && (!last[r.client_id] || r.created_at > last[r.client_id]!)) last[r.client_id] = r.created_at;
      return last;
    },
  });
  const rows = useMemo(() => {
    if (!clients.data || !signals.data) return [];
    const now = new Date();
    const byId = new Map(signals.data.signals.map((s) => [s.clientId, s]));
    return clients.data.map((c) => {
      const s = byId.get(c.id);
      const msg = touches.data?.[c.id] ?? null;
      const lastTouchAt = msg && msg > c.updated_at ? msg : c.updated_at;
      const flags = attentionFlags({
        stage: c.stage,
        isUnresponsive: c.is_unresponsive,
        snoozedUntil: c.attention_snoozed_until,
        hasUpcoming: s?.hasUpcoming ?? false,
        lastDoneAt: s?.lastDoneAt ?? null,
        lastMissedAt: s?.lastMissedAt ?? null,
        lastTouchAt,
      }, now);
      const snoozed = !!c.attention_snoozed_until && new Date(c.attention_snoozed_until) > now;
      return { client: c, flags, snoozed };
    });
  }, [clients.data, signals.data, touches.data]);
  return { rows, isLoading: clients.isLoading || signals.isLoading, error: signals.error };
}

function AttentionPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const { data: settings } = useQuery(settingsQuery);
  const { rows, isLoading, error } = useAttention();
  const [draft, setDraft] = useState<WhatsAppDraft | null>(null);
  const tab = (TABS.some((t) => t.value === search.tab) ? search.tab : "all") as Tab;
  const q = search.q ?? "";

  const flagged = rows.filter((r) => r.flags.length);
  const snoozed = rows.filter((r) => r.snoozed);
  const s = q.trim().toLowerCase();
  const visible = flagged.filter(
    (r) => (tab === "all" || r.flags.some((f) => f.reason === tab)) &&
      (!s || r.client.full_name.toLowerCase().includes(s) || (r.client.ehr_id ?? "").includes(s)),
  );
  const count = (t: Tab) => (t === "all" ? flagged.length : flagged.filter((r) => r.flags.some((f) => f.reason === t)).length);

  async function snooze(c: Client, days: number | null, reason: string) {
    const until = days === null ? null : toIstIso(addDaysKey(istDateKey(), days), "00:00");
    const { error: e } = await supabase.from("clients")
      .update({ attention_snoozed_until: until, attention_snooze_reason: days === null ? null : reason }).eq("id", c.id);
    if (e) { toast.error(e.message); return; }
    toast.success(days === null ? `${c.full_name} is back on the list` : `${c.full_name} hidden until ${addDaysKey(istDateKey(), days)}`);
    void queryClient.invalidateQueries({ queryKey: ["clients"] });
  }

  function checkIn(c: Client) {
    if (!settings) return;
    setDraft({
      title: `Check-in · ${c.full_name}`,
      kind: "checkin",
      text: buildMessage("checkin", settings, { clientName: c.full_name }),
      clientId: c.id,
      clientName: c.full_name,
      phone: c.phone,
      link: settings.defaultZoomLink,
    });
  }

  return (
    <div>
      <PageHeader eyebrow={`${flagged.length} clients`} title="Needs attention">
        <Button asChild variant="outline" size="sm">
          <Link to="/unr">UNR follow-ups</Link>
        </Button>
      </PageHeader>
      <div className="mb-4 flex flex-col gap-3">
        <Input
          placeholder="Search name or EHR ID…"
          value={q}
          onChange={(e) => void navigate({ to: ".", search: { tab: search.tab, q: e.target.value || undefined }, replace: true })}
          className="sm:max-w-xs"
        />
        <div className="flex flex-wrap gap-1.5">
          {TABS.map((t) => (
            <button
              key={t.value}
              onClick={() => void navigate({ to: ".", search: { tab: t.value === "all" ? undefined : t.value, q: search.q } })}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-semibold",
                tab === t.value ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-primary/50",
              )}
            >
              {t.label} · {count(t.value)}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <p className="text-sm text-destructive">Couldn't read your calendar: {(error as Error).message}</p>
      ) : isLoading ? (
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      ) : visible.length === 0 ? (
        <EmptyState title="All caught up 🎉">No clients need attention here right now.</EmptyState>
      ) : (
        <div className="surface-card divide-y divide-border overflow-hidden">
          {visible.map(({ client: c, flags }) => (
            <div key={c.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{c.full_name}</p>
                <p className="tabular text-xs text-muted-foreground">EHR {c.ehr_id ?? "—"} · {c.phone ? `+${c.phone}` : "no number"}</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {flags.map((f) => <Badge key={f.reason} variant={REASON_VARIANT[f.reason]}>{f.label}</Badge>)}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="whatsapp" onClick={() => checkIn(c)}><Send /> Check in</Button>
                <Button asChild size="sm" variant="soft">
                  <Link to="/book" search={{ clientId: c.id, type: nextCallTypeForStage(c.stage) }}><CalendarPlus /> Book call</Link>
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button size="sm" variant="outline"><BellOff /> Snooze <ChevronDown /></Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => void snooze(c, 1, "followed_up")}>Followed up today</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => void snooze(c, 7, "vacation")}>On vacation / pause · 1 week</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => void snooze(c, 14, "vacation")}>On vacation / pause · 2 weeks</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => void snooze(c, 30, "vacation")}>On vacation / pause · 1 month</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          ))}
        </div>
      )}

      {snoozed.length > 0 && (
        <details className="mt-6">
          <summary className="cursor-pointer text-sm font-semibold text-muted-foreground">Snoozed · {snoozed.length}</summary>
          <div className="surface-card mt-2 divide-y divide-border">
            {snoozed.map(({ client: c }) => (
              <div key={c.id} className="flex items-center gap-3 p-3 text-sm">
                <span className="min-w-0 flex-1 truncate">
                  {c.full_name} · {c.attention_snooze_reason === "vacation" ? "On vacation / pause" : "Followed up"} until{" "}
                  {istDateKey(c.attention_snoozed_until!)}
                </span>
                <Button size="sm" variant="ghost" onClick={() => void snooze(c, null, "")}><RotateCcw /> Bring back</Button>
              </div>
            ))}
          </div>
        </details>
      )}
      <WhatsAppDialog draft={draft} onClose={() => setDraft(null)} onSent={() => void queryClient.invalidateQueries({ queryKey: ["attention-touches"] })} />
    </div>
  );
}
