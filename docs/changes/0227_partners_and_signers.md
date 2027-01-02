# 0227: partners are greeted, and a document is chased until it is signed (REQ-132, REQ-112, REQ-150)

**Why.** Holiday greetings went to advertisers only. A document to sign got a reminder only when a person remembered to send one.

**What.** The two SQL parts of kit 0.135.0.
- Distributors (active or paused), active referral partners and active suppliers get the words of the day: no code, no points, no link to buy (`partner_holiday_greeting`). Not the team, not who unsubscribed, bounced or texted STOP, and not an advertiser who turned offers off. An advertiser who also works with us gets the advertiser's email only.
- `app.sign_docs_chase()` runs at 9:20 each morning: reminders 2, 5 and 10 days after the first email, then one To do to call. The To do closes when they sign or the document is withdrawn. Program terms keep their own reminders (0222). Where "Only a person writes to them" is on, no email goes out and the To do comes after 2 days.
- Nothing goes out while the site has no address of its own.
- Kit 0.136.0 in the website and the phone app.

**Different from the kit.** `app.marketing_rested` is left out: `app.offer_mail_recent` (0226) already keeps two days between offers.

**Who.** Operations, Sales and Admins see the reminders on the document and get the To do of their desk.

**Old rows.** Documents sent in the last 45 days are chased from the first morning. Older ones are left alone.

**Tests.** `db/tests/99_zz_greetings.sql`, `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_sign_chase.sql`, `tests/unit/emails.test.ts`.

**Undo.** Take `sign_chase` out of `src/server/tick.ts`, and a new migration in which `app.greeting_partners` returns nothing.

Deck: none, two small reminders that run by themselves
