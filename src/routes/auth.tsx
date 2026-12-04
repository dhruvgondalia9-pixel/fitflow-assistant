import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { lovable } from "@/integrations/lovable/index";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import coachImg from "@/assets/coach-desk.jpg";
import { PhoneAccess } from "@/components/app/PhoneAccess";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Mail, Loader2 } from "lucide-react";
import { sendEmailSignIn } from "@/lib/email-signin";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — Elevate Coach Desk" },
      { name: "description", content: "Sign in to your Elevate Coach Desk." },
      { property: "og:title", content: "Sign in — Elevate Coach Desk" },
      { property: "og:description", content: "Sign in to your Elevate Coach Desk." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function GoogleLogo() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
    </svg>
  );
}

function AuthPage() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [sentEmail, setSentEmail] = useState("");
  const [emailError, setEmailError] = useState("");

  useEffect(() => {
    let active = true;
    const url = new URL(window.location.href);
    const hash = new URLSearchParams(url.hash.slice(1));
    const callbackError = hash.get("error_description") ?? url.searchParams.get("error_description");
    if (callbackError) {
      setEmailError("This sign-in link has expired or could not be opened. Request a new link below.");
      url.hash = "";
      ["error", "error_code", "error_description"].forEach((key) => url.searchParams.delete(key));
      window.history.replaceState(null, "", url);
    }
    supabase.auth.getUser().then(({ data }) => {
      if (active && data.user) void navigate({ to: "/today", replace: true });
    });
    return () => { active = false; };
  }, [navigate]);

  async function signIn(provider: "google" | "lovable") {
    setBusy(provider);
    try {
      const result = await lovable.auth.signInWithOAuth(provider, {
      redirect_uri: `${window.location.origin}/auth`,
      ...(provider === "google" ? { extraParams: { prompt: "select_account" } } : {}),
    });
    if (result.error) {
      toast.error(result.error.message ?? "Sign in failed");
      setBusy(null);
      return;
    }
    if (result.redirected) return;
      const { data } = await supabase.auth.getUser();
      if (data.user) void navigate({ to: "/today", replace: true });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not open sign-in. Try the email option below.");
    } finally { setBusy(null); }
  }

  async function emailSignIn() {
    setBusy("email");
    setEmailError("");
    try { setSentEmail(await sendEmailSignIn(email, window.location.origin)); }
    catch (error) { setEmailError(error instanceof Error ? error.message : "Could not send the sign-in email."); }
    finally { setBusy(null); }
  }

  return (
    <div className="grid min-h-screen bg-background md:grid-cols-2">
      <div className="relative hidden overflow-hidden md:block">
        <img src={coachImg} alt="Coach at his desk on a video call" width={1024} height={1280} className="h-full w-full object-cover" />
        <div className="absolute inset-x-6 bottom-6 rounded-xl bg-card/90 p-5 backdrop-blur">
          <p className="eyebrow">Today at a glance</p>
          <p className="mt-1 font-display text-xl font-bold">Calls, reminders and replies — sorted before 9 AM.</p>
        </div>
      </div>
      <div className="paper-grid flex items-center justify-center p-6">
        <div className="surface-card w-full max-w-sm p-8 animate-rise">
          <span className="flex size-10 items-center justify-center rounded-xl bg-primary font-display text-xl font-extrabold text-accent">
            E
          </span>
          <h1 className="mt-5 text-3xl font-extrabold">Welcome back, coach</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Use your ElevateNow Google account — the same one as your calendar.
          </p>
          <div className="mt-7 flex flex-col gap-3">
            <Button variant="outline"
              type="button"
              onClick={() => signIn("google")}
              disabled={!!busy}
              className="h-11"
            >
              <GoogleLogo />
              {busy === "google" ? "Opening Google…" : "Continue with Google"}
            </Button>
            <Button type="button" variant="outline" className="h-11" disabled={!!busy} onClick={() => signIn("lovable")}>
              <LovableMark />
              Continue with Lovable
            </Button>
          </div>
          <form className="mt-6 space-y-3 border-t border-border pt-5" onSubmit={(event) => { event.preventDefault(); void emailSignIn(); }}>
            <h2 className="text-sm font-semibold">Sign in with email</h2>
            <div className="space-y-1.5">
              <Label htmlFor="signin-email">Account email</Label>
              <Input id="signin-email" type="email" autoComplete="email" required value={email} onChange={(event) => { setEmail(event.target.value); setSentEmail(""); }} disabled={!!busy} />
            </div>
            {sentEmail && <p role="status" className="text-sm text-success">Sign-in email sent to {sentEmail}. Open its link on this phone. Check spam if needed.</p>}
            {emailError && <p role="alert" className="text-sm text-destructive">{emailError}</p>}
            <Button type="submit" variant="outline" className="w-full" disabled={!!busy || !email.trim()}>
              {busy === "email" ? <Loader2 className="animate-spin" /> : <Mail />} {sentEmail ? "Resend sign-in email" : "Email me a sign-in link"}
            </Button>
          </form>
          <div className="mt-6 space-y-3 border-t border-border pt-5">
            <h2 className="text-sm font-semibold">Sign in with phone</h2>
            <PhoneAccess mode="signin" onSignedIn={() => navigate({ to: "/today", replace: true })} onEmailFallback={() => {
              const input = document.getElementById("signin-email");
              input?.scrollIntoView({ block: "center", behavior: "smooth" });
              input?.focus();
            }} />
            <p className="text-xs text-muted-foreground">First link your phone in Settings while signed in with your existing account.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
