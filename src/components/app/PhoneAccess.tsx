import { useEffect, useState } from "react";
import { Loader2, Smartphone } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { phoneAuthError, sendPhoneLink, sendPhoneSignIn, verifyPhoneCode } from "@/lib/phone-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function PhoneAccess({ mode, onSignedIn, onEmailFallback }: { mode: "link" | "signin"; onSignedIn?: () => void; onEmailFallback?: () => void }) {
  const [phone, setPhone] = useState(mode === "link" ? "9265883480" : "");
  const [pending, setPending] = useState<{ phone: string; userId?: string } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [linkedPhone, setLinkedPhone] = useState("");

  useEffect(() => {
    if (mode !== "link") return;
    let active = true;
    supabase.auth.getUser().then(({ data }) => {
      if (active) setLinkedPhone(data.user?.phone ?? "");
    });
    return () => { active = false; };
  }, [mode]);

  async function send() {
    setBusy(true);
    setError("");
    try {
      setPending(mode === "link" ? await sendPhoneLink(phone) : { phone: await sendPhoneSignIn(phone) });
      setCode("");
    } catch (e) { setError(phoneAuthError(e)); }
    finally { setBusy(false); }
  }

  async function verify() {
    if (!pending) return;
    setBusy(true);
    setError("");
    try {
      const user = await verifyPhoneCode(pending.phone, code, pending.userId);
      if (mode === "link") {
        setLinkedPhone(user.phone ?? pending.phone);
        setPending(null);
      } else onSignedIn?.();
    } catch (e) { setError(phoneAuthError(e)); }
    finally { setBusy(false); }
  }

  if (mode === "link" && linkedPhone && !pending) {
    return <p className="text-sm text-success" role="status">{linkedPhone.startsWith("+") ? linkedPhone : `+${linkedPhone}`} is linked to this account.</p>;
  }

  return (
    <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); if (pending) void verify(); else void send(); }}>
      {!pending ? <div className="space-y-1.5">
        <Label htmlFor={`phone-${mode}`}>Phone number</Label>
        <Input id={`phone-${mode}`} type="tel" autoComplete="tel" placeholder="+91 92658 83480" value={phone} onChange={(e) => setPhone(e.target.value)} disabled={busy} required />
      </div> : <div className="space-y-1.5">
        <p className="text-sm text-muted-foreground" role="status">SMS code sent to {pending.phone}</p>
        <Label htmlFor={`code-${mode}`}>Verification code</Label>
        <Input id={`code-${mode}`} inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} disabled={busy} required />
      </div>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {error && onEmailFallback && <Button type="button" variant="soft" className="w-full" onClick={onEmailFallback}>Use my account email instead</Button>}
      <Button type="submit" variant="outline" className="w-full" disabled={busy || (pending ? !code.trim() : !phone.trim())}>
        {busy ? <Loader2 className="animate-spin" /> : <Smartphone />}
        {pending ? (mode === "link" ? "Verify and link phone" : "Verify and sign in") : (mode === "link" ? "Send linking code" : "Send sign-in code")}
      </Button>
      {pending && <div className="flex justify-between gap-2">
        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => { setPending(null); setError(""); }}>Change number</Button>
        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void send()}>Resend code</Button>
      </div>}
    </form>
  );
}