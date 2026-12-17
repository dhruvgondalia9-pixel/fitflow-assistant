import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { ArrowRight, BellRing, CalendarCheck2, MessageCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/app/BrandLogo";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Elevate Coach Desk — client messages, booking & reminders" },
      {
        name: "description",
        content: "One desk for onboarding texts, Zoom call booking, morning reminders and rescheduling for ElevateNow coaching.",
      },
      { property: "og:title", content: "Elevate Coach Desk" },
      {
        property: "og:description",
        content: "Onboarding texts, call booking, reminders and rescheduling for ElevateNow coaching.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const navigate = useNavigate();
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) navigate({ to: "/today", replace: true });
    });
  }, [navigate]);

  return (
    <div className="paper-grid flex min-h-screen flex-col bg-background">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-6">
        <span className="flex items-center gap-2.5">
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary font-display text-lg font-extrabold text-accent">
            E
          </span>
          <span className="font-display text-lg font-bold">Coach Desk</span>
        </span>
        <Button asChild variant="outline" size="sm">
          <Link to="/auth">Sign in</Link>
        </Button>
      </header>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-6 pb-20">
        <p className="eyebrow">Elevate Now · Coaching</p>
        <h1 className="mt-4 max-w-3xl text-[2.6rem] font-extrabold leading-[1.08] sm:text-5xl md:text-7xl">
          Less texting. <span className="rounded-xl bg-accent px-2 text-accent-foreground [box-decoration-break:clone] [-webkit-box-decoration-break:clone]">More coaching.</span>
        </h1>
        <p className="mt-6 max-w-xl text-lg text-muted-foreground">
          Onboarding messages, call booking, 9 AM reminders and reschedules — all from your calendar, in a couple of taps.
        </p>
        <div className="mt-8">
          <Button asChild variant="energy" size="lg">
            <Link to="/auth">
              Open my desk <ArrowRight />
            </Link>
          </Button>
        </div>
        <div className="mt-16 grid gap-4 md:grid-cols-3">
          {[
            { icon: MessageCircle, t: "Keeps you in touch", d: "Personal check-ins and follow-ups for your clients." },
            { icon: CalendarCheck2, t: "Books in one go", d: "Right title, length and weekly repeat, every time." },
            { icon: BellRing, t: "Reminds every morning", d: "Each client gets their time and Zoom link." },
          ].map((f) => (
            <div key={f.t} className="surface-card p-5">
              <f.icon className="size-5 text-primary" />
              <h3 className="mt-3 text-base font-bold">{f.t}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{f.d}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
