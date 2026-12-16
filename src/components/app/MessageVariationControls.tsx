import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Dices, LoaderCircle, Sparkles } from "lucide-react";
import { MESSAGE_TONES, TONE_LABELS, MESSAGE_VARIATION_COUNT, messageVariation, toggleLinkInText, type MessageTone } from "@/lib/coach-rules";
import { rephraseMessage } from "@/lib/message-rephrase.functions";
import { Button } from "@/components/ui/button";

export function MessageVariationControls({ source, text, kind, clientName, link, withLink, onChange }: {
  source: string; text: string; kind: string; clientName: string; link: string; withLink: boolean; onChange: (text: string) => void;
}) {
  const [tone, setTone] = useState<MessageTone>("friendly");
  const [index, setIndex] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const request = useRef(0);
  const latest = useRef({ text, link, withLink });
  latest.current = { text, link, withLink };
  const alive = useRef(true);
  const rewrite = useServerFn(rephraseMessage);
  const ai = useMutation({ mutationFn: (input: Parameters<typeof rewrite>[0]) => rewrite(input), retry: false });
  useEffect(() => {
    alive.current = true;
    request.current++;
    setIndex(null); setTone("friendly"); setNotice("");
    return () => { alive.current = false; request.current++; };
  }, [source, clientName]);
  function apply(nextTone: MessageTone, nextIndex: number) {
    request.current++;
    setTone(nextTone); setIndex(nextIndex); setNotice("");
    onChange(toggleLinkInText(messageVariation(source, kind, clientName, nextTone, nextIndex), link, withLink));
  }
  async function rephrase() {
    const id = ++request.current;
    setNotice("");
    try {
      const result = await ai.mutateAsync({ data: { text: toggleLinkInText(text, link, false), clientName, tone } });
      if (!alive.current || id !== request.current) return;
      if (toggleLinkInText(latest.current.text, latest.current.link, false) !== toggleLinkInText(text, link, false)) { setNotice("You edited the draft while AI was working. Your edits were kept."); return; }
      if (result.text) { onChange(toggleLinkInText(result.text, latest.current.link, latest.current.withLink)); setNotice("AI rewrite ready — review before sending."); }
      else setNotice(result.error ?? "AI unavailable. Use Shuffle Variation instead.");
    } catch {
      if (alive.current && id === request.current) setNotice("AI unavailable. Your draft is unchanged; Shuffle Variation works without AI.");
    }
  }
  return <div className="space-y-2 rounded-xl border border-border bg-secondary/40 p-3">
    <div className="flex flex-wrap gap-2" role="group" aria-label="Message tone">
      {MESSAGE_TONES.map((value) => <Button key={value} size="sm" variant={tone === value ? "default" : "outline"} aria-pressed={tone === value} disabled={ai.isPending} onClick={() => apply(value, index ?? 0)}>{TONE_LABELS[value]}</Button>)}
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" variant="outline" disabled={ai.isPending} onClick={() => apply(tone, index === null ? 0 : (index + 1) % MESSAGE_VARIATION_COUNT)}><Dices /> Shuffle Variation</Button>
      <Button size="sm" variant="soft" disabled={ai.isPending || !text.trim()} onClick={() => void rephrase()}>{ai.isPending ? <LoaderCircle className="animate-spin" /> : <Sparkles />}{ai.isPending ? "Rephrasing…" : "AI Rephrase"}</Button>
      <span className="text-xs font-semibold text-muted-foreground">{index === null ? "Original draft" : `Variation ${index + 1} of ${MESSAGE_VARIATION_COUNT}`}</span>
      <Button size="sm" variant="ghost" disabled={ai.isPending} onClick={() => { request.current++; setIndex(null); setNotice(""); onChange(toggleLinkInText(source, link, withLink)); }}>Restore original</Button>
    </div>
    <p className="text-xs text-muted-foreground">Shuffle and tone choices replace edits using the original draft. AI rewrites your current text and uses AI credits.</p>
    {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
  </div>;
}
