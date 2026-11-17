import { DEFAULT_HOURS, DEFAULT_TEMPLATES, type TemplateKey, type WorkingHours } from "./coach-rules";

export type SettingsRow = {
  coach_name?: string | null;
  coach_first_name?: string | null;
  default_zoom_link?: string | null;
  onboarding_template?: string | null;
  reminder_template?: string | null;
  confirm_template?: string | null;
  reschedule_template?: string | null;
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
  return {
    coachName: row?.coach_name || "Dhruv Gondalia",
    coachFirstName: row?.coach_first_name || "Dhruv",
    defaultZoomLink: row?.default_zoom_link || null,
    hours: {
      startHour: row?.work_start_hour ?? DEFAULT_HOURS.startHour,
      endHour: row?.work_end_hour ?? DEFAULT_HOURS.endHour,
      stretchEndHour: row?.stretch_end_hour ?? DEFAULT_HOURS.stretchEndHour,
    },
    templates: {
      onboarding: row?.onboarding_template || DEFAULT_TEMPLATES.onboarding,
      reminder: row?.reminder_template || DEFAULT_TEMPLATES.reminder,
      confirm: row?.confirm_template || DEFAULT_TEMPLATES.confirm,
      reschedule: row?.reschedule_template || DEFAULT_TEMPLATES.reschedule,
    },
  };
}
