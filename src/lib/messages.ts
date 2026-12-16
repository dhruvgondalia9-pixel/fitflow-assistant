import {
  CALL_TYPES,
  messageVariation,
  type MessageTone,
  fillTemplate,
  firstName,
  formatDateShort,
  formatTime12,
  includesLink,
  templateWithLink,
  toggleLinkInText,
  type CallType,
  type TemplateKey,
} from "./coach-rules";
import type { CoachSettings } from "./settings-shape";

export function buildMessage(
  kind: TemplateKey,
  settings: CoachSettings,
  opts: { clientName: string; type?: CallType; start?: string; link?: string | null; addLink?: boolean; variation?: number; tone?: MessageTone },
) {
  const include = includesLink(kind, opts.addLink ?? false) && !!opts.link;
  const text = fillTemplate(templateWithLink(settings.templates[kind], include), {
    first_name: firstName(opts.clientName),
    coach_first_name: settings.coachFirstName,
    call_name: opts.type ? CALL_TYPES[opts.type].friendly : "call",
    date: opts.start ? formatDateShort(opts.start) : "",
    time: opts.start ? formatTime12(opts.start) : "",
    link: include ? (opts.link ?? "") : "",
  });
  const varied = opts.variation === undefined && opts.tone === undefined ? text : messageVariation(text, kind, opts.clientName, opts.tone ?? "friendly", opts.variation ?? 0);
  return toggleLinkInText(varied, opts.link ?? "", include);
}
