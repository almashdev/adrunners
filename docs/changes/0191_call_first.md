# 0191: a call before the first email or quote (REQ-150)

**Why.** Sales could email or quote a lead with a phone number without a word on the phone.

**What.**

- `app.lead_call_first` says what a lead still needs: nobody has it (take it), no call is on record (call and say how it went), or it is another person's. It is asked before the first email (`app.lead_email_send`), the first quote (`booking_quote`) and the question to an advertiser (`booking_info_ask`), also when an email from the inbox goes to a lead.
- The refusal comes with the step: the page shows the reason in place of the button, with **Take it**, **Call**, the results of a call and **They asked us not to call**.
- Never held: a lead with no phone number, one who asked not to be called (`lead.no_call`, new), one who wrote to us by email, chat or text, one who waits for an answer, somebody who wants to deliver, an advertiser who has booked before, and a lead past Contacted.
- Texts are free, as before. A quote can be looked at before the call.

**Who.** Sales and Operations are held. Admins go on without. The agents and the follow-ups of 0181 to 0183 do not ask, so they work as before.

**No email and no alert changes.** Old rows: a lead that was emailed or called before counts as done.

**Tests.** `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzz_call_first.sql`, `tests/e2e/supply.spec.ts`.

**Undo.** A new migration that restores the patched functions. The column can stay.
