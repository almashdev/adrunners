# 0227: documents to sign are chased, distributors are greeted (REQ-150)

**Why.** A document waited until someone remembered it. Distributors heard nothing on a holiday.

**What.**
- Kit `sign-docs-chase`: a reminder 2, 5 and 10 days after the first email, then one To do to call. The tick runs it at 09:15. Program terms keep their own reminders (0222), so nobody hears twice.
- Kit `greeting-partners`: each active or paused distributor gets the words of the day: no code, no button, own footer, one-click unsubscribe.
- The two days between emails with offers stay as 0226 made them. `app.marketing_rested` is the same rule under the kit's name.
- The chat says "Nobody on the team is available right this minute". The text check now refuses the old wording.

**Old rows.** Documents sent in the last 45 days join the reminders from the next morning.

**Test.** `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_chase_greeting.sql`, `tests/unit/emails.test.ts`.

**Undo.** A new migration, and take the job out of the tick.
