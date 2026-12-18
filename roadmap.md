# Roadmap

- [x] Add date-wise Schedule browsing for previous and future days, with a date picker and previous/next navigation; real calendar, refresh retention, desktop and phone verified

- [x] Needs attention list: no call booked, missed & unscheduled, overdue >8 days, stalled UNR; check-in message, book, snooze

- [x] Correct mobile sign-in return handling; verify existing-account access (email delivery/link-click still requires the user's inbox)
- [x] Remove Read a message from the application
- [x] Show current and next call at the top of Today
- [x] Add Zoom Phone audio action with the client's number; Android copies the number because Zoom does not support direct dialing there
- [x] Add a UNR client section with four editable daily tap-to-send reminders and daily chat-open tracking

- [x] Import the uploaded 63 active-client names, EHR IDs and WhatsApp numbers, matching existing clients by EHR ID; retain other clients
- [x] Make Zoom links optional and unchecked for every message, including call and bulk messages

- [x] Add existing-account email-link sign-in for mobile and explain the missing SMS setup

- [x] Add phone sign-in and verified phone linking in Settings without creating another account
- [ ] Enable SMS delivery and verify the linked phone — blocked: SMS provider credentials are missing; Dhruv must configure SMS delivery and enter the received code

- [x] Client list with WhatsApp number, EHR ID, stage; import from calendar
- [x] One-tap onboarding message (WhatsApp tap-to-send)
- [x] Quick booking (assessment 45m, demo 15m, weekly 15m repeating) with open-slot finder
- [x] Today page with morning reminders + Zoom link from calendar
- [x] Reschedule (this week / all following) + reschedule message
- [x] New messages: introduction (new text), 10-min, 5-min, join now, didn't join, workout shared — editable in Settings
- [x] Bulk message many clients
- [x] Banana-yellow "not done" calls synced with Google Calendar + options (didn't-join msg, reschedule, mark done)
- [x] Day summary box (done / not done / moved / by call type)
- [x] Google-Calendar-style day view incl. other calendar events
- [x] Installable on phone (Add to Home screen)
- [x] Yellow calls on their own "To reschedule" page; Today shows only a short link
- [x] Every outgoing message has an optional "Add Zoom link" checkbox, off by default
- [ ] Automatic WhatsApp sending + 9 AM auto reminders — blocked: needs the WhatsApp Business connection (Meta) set up by Dhruv

- [x] Show current-month completed video/audio call totals and remaining calls beside booked calls; verified colour, IST month, three-call goal, real calendar and mobile layout

- [x] Deliver the previously requested complete source ZIP, excluding credentials, dependencies and live client data

- [x] Apply Midnight Slate & Emerald, action-first monthly status, and large phone controls; verified real Today/Schedule and message dialog at desktop, 390px and 640px

- [x] Quick video/audio/missed outcomes with Calendar colour sync and missed-message editor; fake-call interaction tests pass, no live Calendar events changed in verification
- [x] Collapsible morning brief and manual per-call reminder queue; real screen and fake-message queue checked, no client messages sent in verification
- [x] Monthly client coverage filters, status, booking and nudges; real desktop and 390px phone screens checked
- [x] Mobile bottom menu shows Needs attention in place of UNR; UNR stays in the desktop menu and behind a link on the Needs attention page

- [x] Add instant message variations, four tones, coach-only AI rephrasing, and queue rotation; factual-preservation tests, desktop/390px controls, and a live AI rewrite passed without sending messages
- [x] Install the Dynamic Ascending E logo, branded midnight loading screen, favicon and phone app icons; desktop/phone splash and landing checked, initial-load/background-refresh tests pass (live coach Calendar screen not checked: test session has no coach role)
