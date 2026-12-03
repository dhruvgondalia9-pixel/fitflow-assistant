import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CalendarPlus, Loader2, MessageCircle, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { CallTypeBadge } from "@/components/app/CallTypeBadge";
import { ClientPicker } from "@/components/app/ClientPicker";
import { PageHeader } from "@/components/app/PageHeader";
import { WhatsAppDialog, type WhatsAppDraft } from "@/components/app/WhatsAppDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { analyzeClientMessage } from "@/lib/assistant.functions";
import { formatDateKey, formatDateShort, formatTime12, istDateKey, istTimeKey, toIstIso } from "@/lib/coach-rules";
import { clientsQuery, settingsQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/assistant")({
  head: () => ({
    meta: [
      { title: "Read a message — Elevate Coach Desk" },
      { name: "description", content: "Paste a client's WhatsApp message and see the time they want and your availability." },
      { property: "og:title", content: "Read a message — Elevate Coach Desk" },
      { property: "og:description", content: "See the time a client wants and whether you're free." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AssistantPage,
});

type Result = Awaited<ReturnType<typeof analyzeClientMessage>>;

const STATUS = {
  free: { label: "You're free", variant: "success" },
  stretch: { label: "Free · late slot", variant: "warning" },
  busy: { label: "Busy", variant: "destructive" },
  outside: { label: "Not a slot you take", variant: "destructive" },
} as const;

function AssistantPage() {
  const analyze = useServerFn(analyzeClientMessage);
  const { data: clients = [] } = useQuery(clientsQuery);
  const { data: settings } = useQuery(settingsQuery);
  const [clientId, setClientId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [reply, setReply] = useState("");
  const [draft, setDraft] = useState<WhatsAppDraft | null>(null);

  const client = clients.find((c) => c.id === clientId) ?? null;

  async function run() {
    setLoading(true);
    setResult(null);
    try {
      const r = await analyze({ data: { message, clientId } });
      setResult(r);
      setReply(r.draftReply);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const bookLink = (start: string) => ({
    clientId: clientId ?? undefined,
    type: result?.callType,
    date: istDateKey(start),
    time: istTimeKey(start),
  });

  return (
    <div>
      <PageHeader eyebrow="AI assistant" title="Read a client's message" />
      <div className="grid grid-cols-1 gap-6 [&>*]:min-w-0 lg:grid-cols-[1fr_1.1fr]">
        <div className="surface-card space-y-5 p-6">
          <div className="space-y-1.5">
            <Label>Who sent it?</Label>
            <ClientPicker value={clientId} onChange={setClientId} allowNone placeholder="Pick the client (optional)" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="msg">Their message</Label>
            <Textarea
              id="msg"
              rows={7}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={'e.g. "Hi Dhruv, can we do tomorrow around 6 pm? If not, Friday after 5 works"'}
            />
          </div>
          <Button variant="energy" className="h-11 w-full" disabled={loading || message.trim().length < 2} onClick={run}>
            {loading ? <Loader2 className="animate-spin" /> : <Sparkles />} {loading ? "Reading & checking calendar…" : "Read & check my calendar"}
          </Button>
        </div>

        <div className="space-y-4">
          {!result && !loading && (
            <div className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
              The summary, requested times and your availability will show here.
            </div>
          )}
          {result && (
            <>
              <div className="surface-card bg-primary p-5 text-primary-foreground animate-rise">
                <div className="flex items-center justify-between gap-2">
                  <p className="eyebrow !text-primary-foreground/60">Summary</p>
                  <CallTypeBadge type={result.callType} />
                </div>
                <p className="mt-2 font-display text-xl font-bold leading-snug">{result.summary}</p>
              </div>

              {result.requests.length === 0 && (
                <p className="surface-card p-5 text-sm text-muted-foreground">No specific day or time in this message.</p>
              )}

              {result.requests.map((r, i) => (
                <div key={i} className="surface-card p-5 animate-rise">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold">
                      {r.startIso
                        ? `${formatDateShort(r.startIso)} at ${formatTime12(r.startIso)}`
                        : `${formatDateKey(r.dateKey!)}${
                            r.window
                              ? ` · ${r.window.start ? formatTime12(toIstIso(r.dateKey!, r.window.start)) : "…"}–${
                                  r.window.end ? formatTime12(toIstIso(r.dateKey!, r.window.end)) : "…"
                                }`
                              : ""
                          }`}
                    </p>
                    {r.status && <Badge variant={STATUS[r.status].variant}>{STATUS[r.status].label}</Badge>}
                  </div>
                  <p className="mt-1 text-xs italic text-muted-foreground">"{r.note}"</p>
                  {r.startIso && (r.status === "free" || r.status === "stretch") && (
                    <Button asChild size="sm" variant="energy" className="mt-3">
                      <Link to="/book" search={bookLink(r.startIso)}>
                        <CalendarPlus /> Book this time
                      </Link>
                    </Button>
                  )}
                  {r.alternatives.length > 0 && (
                    <div className="mt-3">
                      <p className="eyebrow mb-1.5">{r.startIso ? "Closest open slots" : "Open slots"}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {r.alternatives.map((a) => (
                          <Link
                            key={a.start}
                            to="/book"
                            search={bookLink(a.start)}
                            className="tabular rounded-md border border-border bg-card px-2.5 py-1.5 text-xs font-semibold hover:border-primary"
                          >
                            {formatTime12(a.start)}
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}

              <div className="surface-card space-y-3 p-5">
                <Label htmlFor="reply">Suggested reply</Label>
                <Textarea id="reply" rows={4} value={reply} onChange={(e) => setReply(e.target.value)} />
                <Button
                  variant="whatsapp"
                  onClick={() =>
                    setDraft({
                      title: `Reply to ${client?.full_name ?? "client"}`,
                      kind: "reply",
                      text: reply,
                      clientId: client?.id ?? null,
                      clientName: client?.full_name ?? "client",
                      phone: client?.phone ?? null,
                      link: settings?.defaultZoomLink ?? null,
                    })
                  }
                >
                  <MessageCircle /> Send reply on WhatsApp
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
      <WhatsAppDialog draft={draft} onClose={() => setDraft(null)} />
    </div>
  );
}
