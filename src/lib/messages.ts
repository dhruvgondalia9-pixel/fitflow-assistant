import { CALL_TYPES, fillTemplate, firstName, formatDateShort, formatTime12, type CallType, type TemplateKey } from "./coach-rules";
import type { CoachSettings } from "./settings-shape";

export function buildMessage(
  kind: TemplateKey,
  settings: CoachSettings,
  opts: { clientName: string; type?: CallType; start?: string; link?: string | null },
) {
  return fillTemplate(settings.templates[kind], {
    first_name: firstName(opts.clientName),
    coach_first_name: settings.coachFirstName,
    call_name: opts.type ? CALL_TYPES[opts.type].friendly : "call",
    date: opts.start ? formatDateShort(opts.start) : "",
    time: opts.start ? formatTime12(opts.start) : "",
    link: opts.link ?? "",
  });
}
