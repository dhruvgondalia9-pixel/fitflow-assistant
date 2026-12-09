import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck2, Loader2, MessageCircle, RotateCcw, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { DEFAULT_TEMPLATES, TEMPLATE_FIELDS, TEMPLATE_KEYS, type TemplateKey } from "@/lib/coach-rules";
import { templatesToSave } from "@/lib/settings-shape";
import { accessQuery, settingsQuery } from "@/lib/queries";
import { PhoneAccess } from "@/components/app/PhoneAccess";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: "Settings — Elevate Coach Desk" },
      { name: "description", content: "Your name, Zoom link, call hours and message texts." },
      { property: "og:title", content: "Settings — Elevate Coach Desk" },
      { property: "og:description", content: "Your name, Zoom link, call hours and message texts." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

const TEMPLATE_INFO: Record<TemplateKey, { title: string; when: string }> = {
  onboarding: { title: "Introduction (first message)", when: "Sent to new clients to ask their preferred time for the assessment call." },
  reminder: { title: "Morning reminder", when: "Sent on the morning of the call (around 9 AM)." },
  reminder10: { title: "10 minutes before", when: "One tap from the call, 10 minutes before it starts." },
  reminder5: { title: "5 minutes before", when: "One tap from the call, 5 minutes before it starts." },
  started: { title: "Call started — join now", when: "When you've started the call and the client can join." },
  noshow: { title: "Didn't join", when: "After you end a call the client didn't join (yellow calls)." },
  workout: { title: "Workout shared", when: "After you upload the client's workout on their app." },
  confirm: { title: "Booking details", when: "Sent after you book a call." },
  reschedule: { title: "New time", when: "Sent after you move a call." },
  unr_checkin: { title: "UNR · Gentle check-in", when: "A daily check-in for clients you haven't connected with recently." },
  unr_consultation: { title: "UNR · Consultation follow-up", when: "Follow up on arranging the first consultation." },
  unr_restart: { title: "UNR · Fresh start", when: "Encourage a small step back into their routine." },
  unr_support: { title: "UNR · Workout support", when: "Ask how workouts are going and offer adjustments." },
  workout_reminder: { title: "Text event · Workout reminder", when: "For calendar events starting with \"Text\" (e.g. \"Text - Name To Do Workout Today\")." },
  workout_followup: { title: "Text event · Workout follow-up", when: "For \"Text\" calendar events that mention a follow up." },
  checkin: { title: "Needs attention · Book-a-call check-in", when: "One tap from the Needs attention list for clients with no call booked." },
};

function SettingsPage() {
  const queryClient = useQueryClient();
  const { data: settings } = useQuery(settingsQuery);
  const { data: access } = useQuery(accessQuery);
  const [coachName, setCoachName] = useState("");
  const [coachFirst, setCoachFirst] = useState("");
  const [zoom, setZoom] = useState("");
  const [hours, setHours] = useState({ start: 11, end: 20, stretch: 21 });
  const [templates, setTemplates] = useState<Record<TemplateKey, string>>(DEFAULT_TEMPLATES);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setCoachName(settings.coachName);
    setCoachFirst(settings.coachFirstName);
    setZoom(settings.defaultZoomLink ?? "");
    setHours({ start: settings.hours.startHour, end: settings.hours.endHour, stretch: settings.hours.stretchEndHour });
    setTemplates(settings.templates);
  }, [settings]);

  async function save() {
    if (!access?.user) return;
    setSaving(true);
    const { error } = await supabase.from("coach_settings").upsert({
      user_id: access.user.id,
      coach_name: coachName.trim() || "Dhruv Gondalia",
      coach_first_name: coachFirst.trim() || "Dhruv",
      default_zoom_link: zoom.trim() || null,
      work_start_hour: hours.start,
      work_end_hour: hours.end,
      stretch_end_hour: Math.max(hours.stretch, hours.end),
      message_templates: templatesToSave(templates),
      onboarding_template: null,
      reminder_template: null,
      confirm_template: null,
      reschedule_template: null,
    });
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Settings saved");
    queryClient.invalidateQueries({ queryKey: ["settings"] });
  }

  return (
    <div>
      <PageHeader eyebrow="Your desk" title="Settings">
        <Button variant="energy" onClick={save} disabled={saving}>
          {saving && <Loader2 className="animate-spin" />} Save changes
        </Button>
      </PageHeader>

      <div className="grid grid-cols-1 gap-6 [&>*]:min-w-0 lg:grid-cols-[1fr_1.4fr]">
        <div className="space-y-6">
          <section className="space-y-4 border-b border-border pb-6">
            <h2 className="flex items-center gap-2 text-lg font-bold"><Smartphone className="size-5" /> Phone sign-in</h2>
            <p className="text-sm text-muted-foreground">Link your phone to your existing email account to keep the same clients, calendar access and settings.</p>
            <PhoneAccess mode="link" />
          </section>
          <section className="surface-card space-y-4 p-6">
            <h2 className="text-lg font-bold">You</h2>
            <div className="space-y-1.5">
              <Label htmlFor="s-name">Name in calendar titles</Label>
              <Input id="s-name" value={coachName} onChange={(e) => setCoachName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="s-first">Name in messages</Label>
              <Input id="s-first" value={coachFirst} onChange={(e) => setCoachFirst(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="s-zoom">Backup Zoom link</Label>
              <Input id="s-zoom" placeholder="https://zoom.us/j/…" value={zoom} onChange={(e) => setZoom(e.target.value)} />
              <p className="text-xs text-muted-foreground">
                Used only when a calendar event has no Zoom meeting of its own.
              </p>
            </div>
          </section>

          <section className="surface-card space-y-4 p-6">
            <h2 className="text-lg font-bold">Hours you take calls</h2>
            <p className="text-xs text-muted-foreground">Only used to suggest slots — never shown to clients.</p>
            <div className="grid grid-cols-3 gap-3">
              {(
                [
                  ["start", "From"],
                  ["end", "Usually until"],
                  ["stretch", "Latest"],
                ] as const
              ).map(([k, label]) => (
                <div key={k} className="space-y-1.5">
                  <Label htmlFor={`h-${k}`}>{label}</Label>
                  <Input
                    id={`h-${k}`}
                    type="number"
                    min={6}
                    max={23}
                    value={hours[k]}
                    onChange={(e) => setHours({ ...hours, [k]: Number(e.target.value) })}
                  />
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">24-hour clock, e.g. 20 = 8 PM.</p>
          </section>

          <section className="surface-card space-y-3 p-6">
            <h2 className="text-lg font-bold">Connections</h2>
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-sm font-medium">
                <CalendarCheck2 className="size-4 text-success" /> Google Calendar
              </span>
              <Badge variant="success">Connected</Badge>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-sm font-medium">
                <MessageCircle className="size-4 text-whatsapp" /> WhatsApp
              </span>
              <Badge variant="warning">Tap-to-send</Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Every message opens in your WhatsApp with the text filled in — you just tap send. Fully automatic sending
              needs your number connected through Meta's official WhatsApp Business connection.
            </p>
          </section>

          <section className="surface-card space-y-3 p-6">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Smartphone className="size-5" /> Use it on your phone
            </h2>
            <ol className="list-decimal space-y-1.5 pl-5 text-sm">
              <li>Open the published app link on your phone.</li>
              <li>
                <b>Android (Chrome):</b> tap ⋮ → <i>Add to Home screen</i> / <i>Install app</i>.
              </li>
              <li>
                <b>iPhone (Safari):</b> tap Share → <i>Add to Home Screen</i>.
              </li>
            </ol>
            <p className="text-xs text-muted-foreground">
              It opens full-screen like an app. Messages open straight in WhatsApp Business on the same phone.
            </p>
          </section>
        </div>

        <section className="surface-card space-y-6 p-6">
          <div>
            <h2 className="text-lg font-bold">Message texts</h2>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {TEMPLATE_FIELDS.map((f) => (
                <span key={f.key} title={f.hint} className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs">
                  {`{${f.key}}`}
                </span>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Zoom links are left out of every message unless you check “Add Zoom link” before sending.
            </p>
          </div>
          {TEMPLATE_KEYS.map((k) => (
            <div key={k} className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor={`t-${k}`}>{TEMPLATE_INFO[k].title}</Label>
                <button
                  type="button"
                  onClick={() => setTemplates({ ...templates, [k]: DEFAULT_TEMPLATES[k] })}
                  className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                >
                  <RotateCcw className="size-3" /> Reset
                </button>
              </div>
              <p className="text-xs text-muted-foreground">{TEMPLATE_INFO[k].when}</p>
              <Textarea
                id={`t-${k}`}
                rows={k === "onboarding" || k === "workout" ? 12 : 5}
                value={templates[k]}
                onChange={(e) => setTemplates({ ...templates, [k]: e.target.value })}
              />
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
