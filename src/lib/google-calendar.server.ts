// Server-only Google Calendar helpers (through the Lovable connector gateway).
const GATEWAY_URL = "https://connector-gateway.lovable.dev/google_calendar/calendar/v3";

export type GEvent = {
  id: string;
  status?: string;
  summary?: string;
  colorId?: string | null;
  eventType?: string;
  attendees?: { self?: boolean; responseStatus?: string }[];
  description?: string | null;
  location?: string | null;
  htmlLink?: string;
  hangoutLink?: string | null;
  recurringEventId?: string;
  recurrence?: string[];
  start: { dateTime?: string; date?: string; timeZone?: string };
  end: { dateTime?: string; date?: string; timeZone?: string };
  originalStartTime?: { dateTime?: string; date?: string };
  conferenceData?: {
    entryPoints?: { entryPointType?: string; uri?: string }[];
    [key: string]: unknown;
  };
  extendedProperties?: { private?: Record<string, string>; shared?: Record<string, string> };
};

export async function calendarFetch<T>(
  path: string,
  init: { method?: string; query?: Record<string, string | undefined>; body?: unknown } = {},
): Promise<T> {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const calendarKey = process.env["GOOGLE_CALENDAR_API_KEY"];
  if (!lovableKey) throw new Error("LOVABLE_API_KEY is not configured");
  if (!calendarKey) throw new Error("Google Calendar is not connected");

  const url = new URL(`${GATEWAY_URL}${path}`);
  for (const [k, v] of Object.entries(init.query ?? {})) if (v !== undefined) url.searchParams.set(k, v);

  const res = await fetch(url, {
    method: init.method ?? "GET",
    headers: {
      Authorization: `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": calendarKey,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
    },
    body: init.body ? JSON.stringify(init.body) : null,
  });
  if (!res.ok) {
    const text = await res.text();
    console.error(`Google Calendar request failed [${res.status}] ${path}: ${text}`);
    throw new Error(`Google Calendar error (${res.status}): ${text.slice(0, 300)}`);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export async function listEvents(timeMin: string, timeMax: string, maxPages = 6, requireComplete = false) {
  const items: GEvent[] = [];
  let pageToken: string | undefined;
  for (let i = 0; i < maxPages; i++) {
    const page = await calendarFetch<{ items?: GEvent[]; nextPageToken?: string }>(
      "/calendars/primary/events",
      {
        query: {
          timeMin,
          timeMax,
          singleEvents: "true",
          orderBy: "startTime",
          maxResults: "250",
          pageToken,
        },
      },
    );
    items.push(...(page.items ?? []));
    if (!page.nextPageToken) break;
    pageToken = page.nextPageToken;
    if (requireComplete && i === maxPages - 1) throw new Error("Calendar has too many events to calculate complete monthly totals. Try again later.");
  }
  return items.filter((e) => e.status !== "cancelled");
}

export async function getBusy(timeMin: string, timeMax: string) {
  const res = await calendarFetch<{
    calendars: Record<string, { busy?: { start: string; end: string }[] }>;
  }>("/freeBusy", {
    method: "POST",
    body: { timeMin, timeMax, timeZone: "Asia/Kolkata", items: [{ id: "primary" }] },
  });
  return res.calendars?.["primary"]?.busy ?? [];
}
