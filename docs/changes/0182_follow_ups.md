# 0182: a lead that does not answer hears from us up to four times (platform REQ-145, REQ-142)

- Before: a lead got one answer, and a quiet one at most two more.
- Now the first answer is message 1. Messages 2, 3 and 4 follow after 20, 44 and 92 hours of silence, between 9 am and 8 pm Toronto, by email. An answer, a booking, a payment, an unsubscribe or a colleague who takes over stops them. A mail of the site about their quote counts as one of the four.
- Late follow-ups open one To do, also when the agent is switched off.
- An email from somebody a colleague already talks to is that colleague's for an hour, with a To do on their list. Then an agent answers it. It stays theirs when they answered, and when somebody else took it.
- No follow-up after an email to the privacy desk or about an open booking.

Test: `db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzz_follow_ups.sql`.
