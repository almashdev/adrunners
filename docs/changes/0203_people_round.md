# 0203 to 0207: answers to people, turns for new leads, the week, and tests (REQ-150)

**0203 Email from a record.** The pages of an advertiser and of a slot request already had the email box and the Inbox kept the answer (0179,
0196). New: an email from a request stands in its notes, the app has the form on both pages and on a lead, and an answer goes to who wrote.
The desk makes a lead of every email, with a To do for all of Sales. For an answer, that lead and its To do are now the writer's, and the To do
opens the conversation. Two answers in a row open one To do.

**0204 One answer to several people.** `app.answer_batch` is the dry run: each person who waits on Unanswered, how they are reached, and why
somebody is left out. The server reads it again when it sends, and each message goes through `lead_email` or `text_send`, so every rule of a
message written by hand holds. Left out: no consent or STOP, a bounced address, call first (0199), a lead of a colleague, people who want to
deliver, chats, a second line of the same person, a closed account. Fifty people at most in one go.

**0205 Turns, claims, missed callers, a rush.** A new lead goes to the salesperson of a returning advertiser (the newest request or lead with an
active person), then to everybody in Sales, then to the Admins. Each turn lasts `lead_unassigned_minutes` (10). Only an Admin takes a lead that
somebody has. A claim ends after `lead_claim_minutes` (120) when nothing was done, from 8:00 to 21:00 only; a contact, a note, a booked call, a
day to call again, a quote or a question keeps it. Leads taken before this release stay. A missed call from a number nobody knows makes one
lead, never for a number on the STOP list, a customer, a distributor, a partner or a supplier, and sends no text. `lead_burst_count` (10) leads
in half an hour raise one alert, then none for six hours.

**0206 The week.** `digest_due('weekly')`: one email on Monday at 7:30 for each staff member, with the lines of their role. The same switch as
the morning email (`digests_on`), and each person may turn it off.

**0207 Tests.** An Admin marks a lead or a request as a test; the pair is marked together. It stays in the lists with the word Test and leaves
every count, alert, To do, digest, export, report and the hub's view. Money or a place on a run takes the mark off, and a paid one cannot get it.

**An expired quote** already had its one follow-up with a link to ask for a new one: `app.job_booking_followups`, `advertiser_quote_expired`.

**Test.** `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_people_round.sql`, `tests/unit/people-round.test.ts`, `tests/e2e/people.spec.ts`.

**Second reading.** A batch says since when each person waits: nothing goes to somebody who was answered after that, also in the middle of the
batch. A lead who left only a phone number is texted by that number.
