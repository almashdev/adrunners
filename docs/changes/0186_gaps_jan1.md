# 0186: small gaps closed (REQ-150)

**Why.** An advertiser had no place to report a problem after delivery. A sign-in from a new device and two joined accounts were told to nobody. Staff could not read a quote before it went. A phone could show a date in its own way.

**What.**

- **Late mail.** `app.outbox_expire` had a time per code (`app.email_life`, 0156). It counts the age from the notice now, and drops a reminder that was settled first: the artwork arrived, the quote was paid, the run is over, the balance is zero, the new date was answered. The reason stands in the email log. An email that is being sent is left alone. Quotes, receipts and answers are never dropped.
- **New device.** `app.advertiser_device` holds words such as "Chrome on Windows", never an address or a full browser line. The first device of an account says nothing. Phones signed in today are known already. A sign-in never fails because of it.
- **Joined accounts.** `app.advertiser_sign_in` keeps the second way to sign in. Before, the closed account's sign-in opened a new empty account. Only an address that signs in gets the email: one that was typed on a form is not proven. Deleting the account removes both sign-ins.
- **A problem reported.** `app.incident_report` from the request link: booked, printed and delivered slots, three a day, the same words once. One To do, one alert, one email to the team, one to the advertiser. Distributors who worked on the run in the last 30 days hear the kind of problem once a day for a route, without the words or the name. Staff settle it with an answer the advertiser reads. The note of the team stays inside.
- **The quote first.** `app.quote_preview` really makes the quote and takes it back, so the numbers are those of the email. The private link is left out. Finance cannot open it, as they cannot send a quote.
- **The chat.** The server puts the name and email of the signed-in advertiser on the conversation. What a browser sends as a name does not replace it.
- **Dates on phones.** No screen of the app writes a date with the phone's own words. A test keeps it so.

**Who.** Incidents: Operations and Admins settle, Sales read and record, Finance read. Quote preview: Sales, Operations and Admins. Website and app both.

**Emails.** New: `account_joined`, `advertiser_problem_received`, `advertiser_problem_settled`, `staff_problem_reported`, `distributor_route_problem`. Changed: `account_security_notice` also for a new device, with a button to the account.

**Not built.** An email when the sign-in address changes: nobody can change the address of an account that signs in. The app has no live chat for advertisers, so the chat part is the website only. The chat already starts the conversation (`src/features/chat/PublicChat.tsx`).

**Old rows.** Nothing is sent for them.

**Tests.** `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzz_gaps_jan1.sql`, `tests/unit/gaps-jan1.test.ts`, `apps/adrunners-native/src/dates.test.ts`.

**Undo.** A new migration that restores the patched functions. The new tables and columns can stay.
