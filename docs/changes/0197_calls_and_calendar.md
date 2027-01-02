# 0197: calls people book themselves, and calendar invites (REQ-150)

**Why.** An advertiser or somebody who wants to deliver had no way to say when to call them. A booked run day, a route day and a call lived only in an email.

**What.**

- **Booking a call.** `/call/<link>` shows the available times of the next two weeks. The link of a slot request works as it is (`slot_booking.public_token`); a lead gets its own (`lead.call_token`), made when it is first sent. The enquiry email, the email to somebody who wants to deliver and the request page lead to it, and staff send it from a lead, once in 12 hours.
- **The hours.** One setting, `call_hours`: a start and an end for each day, the days off, and how long a call is. Edited on Texts and calls by Sales and Admins. It starts as Monday to Friday, 10:00 to 16:00, 15 minutes, two hours of notice. No days at all switches booking off everywhere.
- **No double booking.** `app.call_booking` has an exclusion constraint: two booked calls never share a minute, whoever writes them. There is one shared line, so one call at a time. `app.call_book` also checks the time against the hours and asks for a real phone number. Ten changes a day for each person, twenty tries an hour for each address on the internet.
- **Changing and cancelling.** The same page. The To do moves with the call and closes with it. Staff who cancel write a reason the person reads.
- **Who.** An advertiser: Sales. Somebody who wants to deliver: Operations. Admins see both, Finance none. A lead with an owner alerts, and emails, that person only.
- **Making the call.** The Call button asks the hub, as on a lead (`app.call_target`). The app holds no phone key. The page shows only the last two digits of a number.
- **Calendar.** `src/server/calendar.ts` is the one place that makes a file. `app.calendar_invite` keeps what each calendar shows for one call, run or route, so `app.calendar_next` answers: an invite, an update with a higher number, a cancellation, or nothing. The same email asked again gets the same answer. A run day: the booking confirmed email invites, a new date moves it, a cancellation takes it away. A route: the offer invites. Giving a route back now emails the distributor, so it leaves their calendar.
- **Files on emails.** `notification_outbox.files` and the last argument of `app.email_queue`. The kit's outbox runner knows no files, so an email with one is sent on its own.
- **Personal data.** The copy of an account's data has its calls. Deleting the account cancels them and clears the name, number, address and words, the link and the calendar rows.

**Emails.** New: `call_link`, `call_booked`, `call_reminder`, `call_cancelled`, `staff_call_booked`, `staff_call_cancelled`. Changed: `advertiser_enquiry_received` and `distributor_application_received` offer the call. No reminder goes for a cancelled request, a blocked advertiser or a lead marked spam.

**Old rows.** Nothing is sent for them. A run booked before this has no invite, so its later emails carry no file. A route offered before this gets its entry with its next change.

**Not built.** An email when the sign-in address changes: nobody can change the address of an account that signs in. A reply to an invite: the file asks for none.

**Tests.** `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzz_calls_and_calendar.sql`, `tests/unit/calls-calendar.test.ts`, `tests/e2e/calls.spec.ts`.

**Undo.** A new migration that restores the patched functions. Clear the days of `call_hours` to switch booking off at once. The new tables and columns can stay.
