import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck2, Loader2, MessageCircle, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { DEFAULT_TEMPLATES, TEMPLATE_FIELDS, type TemplateKey } from "@/lib/coach-rules";
import { accessQuery, settingsQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: "Settings — Elevate Coach Desk" },
      { name: "description", content: "Your name, Zoom link, call hours and message texts." },
      { property: "og:title", content: "Settings — Elevate Coach Desk" },
      { property: "og:description", content: "Your name, Zoom link, call hours and message texts." },
    ],
  }),
  component: SettingsPage,
});

const TEMPLATE_INFO: Record<TemplateKey, { title: string; when: string }> = {
  onboarding: { title: "Onboarding (first message)", when: "Sent from the Clients page to new clients." },
  reminder: { title: "Morning reminder", when: "Sent on the day of the call." },
  confirm: { title: "Booking details", when: "Sent after you book a call." },
  reschedule: { title: "Reschedule", when: "Sent after you move a call." },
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
      onboarding_template: templates.onboarding,
      reminder_template: templates.reminder,
      confirm_template: templates.confirm,
      reschedule_template: templates.reschedule,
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
              Messages open in your WhatsApp ready to send. Automatic sending and reading replies turn on once your number is
              on WhatsApp Business.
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
            <p className="mt-2 text-xs text-muted-foreground">These get filled in automatically for each client.</p>
          </div>
          {(Object.keys(TEMPLATE_INFO) as TemplateKey[]).map((k) => (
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
                rows={k === "onboarding" ? 12 : 5}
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
