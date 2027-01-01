# 0175 A day in the database is a day in Toronto (almash REQ-120)

- From 7 or 8 p.m. in Toronto the server's day is already tomorrow. To dos for payouts, referral partners, evidence and bugs made in the evening were due a day late, and the lists of runs began a day late.
- Every function that used the server's day now uses `app.today()`. Same arguments, same answers, same rights.
- Test: `db/tests/99_zzzzzzzzzzzzzzzzzzzzzz_toronto_days.sql` (also with a session clock that is a day ahead).
- Rollback: not needed, the old site works with it.
