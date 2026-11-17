import { createOpenAI } from "@ai-sdk/openai";
import { NoObjectGeneratedError, Output, streamText } from "ai";
import { z } from "zod";
import { createLovableAiGatewayRunIdFetch } from "./run-id.server";

const GATEWAY_BASE = "https://ai.gateway.lovable.dev/v1";
const MODEL = "openai/gpt-6-astra";

export const extractionSchema = z.object({
  summary: z.string(),
  intent: z.enum(["book", "reschedule", "cancel", "question", "other"]),
  call_type_hint: z.enum(["ob", "demo", "weekly", "unknown"]),
  requests: z.array(
    z.object({
      date: z.string().nullable(),
      time: z.string().nullable(),
      window_start: z.string().nullable(),
      window_end: z.string().nullable(),
      note: z.string(),
    }),
  ),
});

export type Extraction = z.infer<typeof extractionSchema>;

export async function extractMeetingRequest(input: {
  message: string;
  clientName: string | null;
  todayKey: string;
  calendarHint: string;
}) {
  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) throw new Error("AI is not configured (missing LOVABLE_API_KEY).");
  const runIdFetch = createLovableAiGatewayRunIdFetch();
  const provider = createOpenAI({
    baseURL: GATEWAY_BASE,
    apiKey,
    headers: { "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "vercel-ai-sdk" },
    fetch: runIdFetch.fetch,
  });

  const instructions = `You help a fitness coach in India read WhatsApp messages from clients.
Extract when the client wants to meet. All times are India Standard Time.
Today is ${input.todayKey}. Upcoming dates: ${input.calendarHint}.
Rules:
- summary: one short plain sentence for the coach, e.g. "Riya wants to move her call to tomorrow evening around 6 PM."
- requests: every concrete day/time the client proposes, in the order mentioned. date as YYYY-MM-DD (resolve "today", "tomorrow", weekday names to the upcoming date). time as 24h HH:mm when a specific time is given, else null. If they give a range like "after 5" or "evening", set window_start/window_end (HH:mm, evening = 17:00-21:00, morning = 11:00-13:00, afternoon = 13:00-17:00, "after 5" = 17:00-21:00). If no day is mentioned but a time is, use today. If nothing about timing, return an empty list.
- note: the client's own words for that request, short.
- intent: book, reschedule, cancel, question or other.
- call_type_hint: ob for a first/consultation/assessment call, demo for a demo, weekly for a regular weekly check-in, else unknown.`;

  const result = streamText({
    model: provider.responses(MODEL),
    instructions,
    messages: [
      {
        role: "user",
        content: `Client${input.clientName ? ` (${input.clientName})` : ""} wrote:\n"""${input.message}"""`,
      },
    ],
    output: Output.object({ schema: extractionSchema }),
    providerOptions: {
      openai: {
        forceReasoning: true,
        reasoningEffort: "low",
        reasoningSummary: "auto",
        store: false,
        include: ["reasoning.encrypted_content"],
      },
    },
  });

  try {
    // Drain the stream so the output resolves.
    for await (const _ of result.textStream) {
      /* consume */
    }
    return (await result.output) as Extraction;
  } catch (error) {
    if (NoObjectGeneratedError.isInstance(error)) {
      throw new Error("The AI couldn't read that message. Try pasting it again.");
    }
    const status = (error as { statusCode?: number }).statusCode;
    if (status === 402) throw new Error("AI credits have run out. Add credits in your Lovable workspace to keep using the assistant.");
    if (status === 429) throw new Error("The AI is busy right now. Please try again in a minute.");
    throw error;
  }
}
