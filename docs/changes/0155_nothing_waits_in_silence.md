# 0155 Nobody waits in silence, and nothing goes out late (REQ-135)

Found by repeating the investigations of December 26: who wrote last and never got an answer, and which jobs say finished with nothing done.

| Found | Now |
|---|---|
| A chat that waited for a person made one To do after 10 minutes, then nothing. It closed itself after 30 minutes. | `app.chat_waits` (job `chat_waits`, every minute): asks once for a contact after 3 minutes, keeps the one they type, and alerts again after 1, 4 and 24 hours, also when the chat closed for a follow-up. A goodbye is not a wait. |
| Mail waits in the outbox while there is no web address, or while the sender refuses it. A route reminder or a 60 minute link could go out days late. | `app.email_life` names how long each such email stays true. `app.outbox_expire` drops it after that. A quote, a receipt or a proof is never dropped. |
| The text of an urgent notice could go out at night. | It is due at 8 in the morning (`app.text_hours`). |
| The email job reported ok when every email was refused or no sender was connected. Route, distributor, waitlist and Admin digest emails that did not queue were only a line in the log. | The job fails with the reason, and self-healing tells the Admins. |
| One notice that could not be written held up all the others. | The others go out, and the job says how many failed. |
| A note topic that failed was tried again every hour. | It rests for 30 days, and three failures end the day. |
| An agent could promise a refund or a credit without an amount. | Refused, with the words to use instead. |
| A signed-in advertiser typed their name, business, email and phone again. | The slot request, contact, estimate and area forms are filled in from the account, on the website and in the app. |

No keys yet for phone alerts, card payouts and Search Console: these jobs wait on purpose and are not failures.

Tests: `db/tests/99_zz_no_silence.sql`, `tests/unit/jobs-say-so.test.ts`, `tests/e2e/account.spec.ts`.
