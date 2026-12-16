<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Email-link sign-in uses shouldCreateUser: false and returns to the public /auth page on the same origin. Why: mobile sign-in must reuse the existing account without new users or premature protected-route redirects.
- OAuth returns to public /auth; one root auth listener defers router and network work until the auth lock releases, and redirects only after getUser validates the account. Why: synchronous callbacks can deadlock mobile sign-in.
- UNR membership is a separate client flag, not a coaching stage. Why: follow-up tracking must not overwrite booking progress.
- Zoom audio actions use documented Zoom Phone URI schemes on supported devices and copy the number on Android. Why: Zoom Phone does not support direct URI dialing on Android.

- Phone sign-in uses existing-user-only SMS OTP; link a phone through the authenticated user's updateUser and phone_change verification, never a separate signup or admin-confirmed phone. Why: both sign-in methods must retain the same user ID and coach access.

- Business rules (call types, titles, durations, hours, templates, IST date math) live in `src/lib/coach-rules.ts` as pure functions with tests in `src/lib/coach-rules.test.ts`; UI and server code import from there so rules stay in one place.
- Google Calendar is the source of truth for calls: the app does not store sessions, it reads events and parses titles / `extendedProperties.private` (`app=elevate-desk`, `clientId`, `callType`). Why: Dhruv also books directly in Calendar.
- All calendar work runs in `createServerFn` handlers behind `requireSupabaseAuth` + `requireCoach` (role `coach` in `user_roles`, auto-granted by email trigger). Why: the calendar connector is the coach's own account.
- WhatsApp sending currently uses `wa.me` tap-to-send links (`src/lib/whatsapp-send.ts`) and logs to `message_log`; the WhatsApp Business connector replaces this once connected. Why: no official API connection yet.
- Call "not done" status lives in Google Calendar as event `colorId` (`MISSED_COLOR_ID`), with `extendedProperties.private.prevColorId`/`callStatus`; `call_activity` only keeps history (missed/done/rescheduled) for the day summary. Why: Dhruv marks calls by colour directly in Calendar, so the colour is the source of truth.
- Message texts are saved as overrides in `coach_settings.message_templates` (only values that differ from defaults); the old per-template columns are legacy fallbacks. Why: improved defaults still reach the coach.
- Zoom links come from each event's Zoom add-on `conferenceData`; the API cannot create Zoom meetings, so a settings fallback link is used when missing.

- "Needs attention" flags come from `attentionFlags` in coach-rules (calendar signals via `getAttentionSignals`, 60 days back/forward); snoozes live on `clients.attention_snoozed_until`. Why: flags derive from Calendar, only the snooze is stored.
- "Text - ..." calendar events become workout reminder/follow-up texts (`parseTextTask` in coach-rules); sent state = a `message_log` row for the event id. Why: Dhruv schedules these in Calendar.
- Monthly coverage is derived from fully paginated Calendar occurrences through authenticated `getMonthlyCallCounts` and pure `monthlyCallCounts`; call cards share one query invalidated after status/reschedule actions. Why: Calendar remains authoritative and totals must never use a partial page or stale stored counter.

- Theme colors and touch sizing live in semantic tokens and shared button styles in src/styles.css; monthly coverage presentation stays in MonthlyCallProgress without changing Calendar count rules. Why: the dark design and mobile controls stay consistent without altering coaching behaviour.

- Quick outcomes use the shared callOutcomePatch and authenticated setCallStatus mutation; activity stores done/missed, not new action types. Why: Calendar colours remain authoritative without schema changes.
- MorningBrief reuses call actions and message_log; queue progress means WhatsApp opened, never confirmed delivery. Why: tap-to-send cannot verify delivery.
- Monthly client filters use URL search and the shared monthly counts query. Why: back navigation retains filters and no second counter can drift.

- Message variants and factual token protection are pure coach-rules functions; shared editor controls use a coach-authenticated server function for AI and restore Zoom links locally. Why: templates, mobile editors, and queues preserve the same facts and approval rules.
