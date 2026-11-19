import { DEFAULT_HOURS, DEFAULT_TEMPLATES, TEMPLATE_KEYS, type TemplateKey, type WorkingHours } from "./coach-rules";

export type SettingsRow = {
  coach_name?: string | null;
  coach_first_name?: string | null;
  default_zoom_link?: string | null;
  onboarding_template?: string | null;
  reminder_template?: string | null;
  confirm_template?: string | null;
  reschedule_template?: string | null;
  message_templates?: unknown;
  work_start_hour?: number | null;
  work_end_hour?: number | null;
  stretch_end_hour?: number | null;
} | null;

export type CoachSettings = {
  coachName: string;
  coachFirstName: string;
  defaultZoomLink: string | null;
  hours: WorkingHours;
  templates: Record<TemplateKey, string>;
};

export function mapSettings(row: SettingsRow): CoachSettings {
  const saved =
    row?.message_templates && typeof row.message_templates === "object"
      ? (row.message_templates as Partial<Record<TemplateKey, string>>)
      : {};
  const legacy: Partial<Record<TemplateKey, string | null | undefined>> = {
    onboarding: row?.onboarding_template,
    reminder: row?.reminder_template,
    confirm: row?.confirm_template,
    reschedule: row?.reschedule_template,
  };
  const templates = {} as Record<TemplateKey, string>;
  for (const k of TEMPLATE_KEYS) templates[k] = saved[k] || legacy[k] || DEFAULT_TEMPLATES[k];
  return {
    coachName: row?.coach_name || "Dhruv Gondalia",
    coachFirstName: row?.coach_first_name || "Dhruv",
    defaultZoomLink: row?.default_zoom_link || null,
    hours: {
      startHour: row?.work_start_hour ?? DEFAULT_HOURS.startHour,
      endHour: row?.work_end_hour ?? DEFAULT_HOURS.endHour,
      stretchEndHour: row?.stretch_end_hour ?? DEFAULT_HOURS.stretchEndHour,
    },
    templates,
  };
}

/** Only store texts that differ from the defaults, so improved defaults still reach Dhruv. */
export function templatesToSave(templates: Record<TemplateKey, string>) {
  const out: Partial<Record<TemplateKey, string>> = {};
  for (const k of TEMPLATE_KEYS) if (templates[k].trim() !== DEFAULT_TEMPLATES[k].trim()) out[k] = templates[k];
  return out;
}
