# 0118 A chat opened by one counts for nobody (almash REQ-112)

- Before: a waiting chat stayed in every person's Live chat number, and its alert stayed unread for everyone else, after a colleague had opened it.
- Now: one staff member opens the chat and it counts for nobody, with its alerts read for all, until the visitor writes again. Unanswered still lists it until somebody answers.
- `app.alert_points_at` and `app.alert_seen` (0109) now come from the kit's `alert-seen` template, and the site uses the kit's `PageSeen` and `OpenedSeen`. Alerts on Admin pages count as opened too.
- Needs the kit version with `@almash/kit/alerts/seen`. Test: `db/tests/99_zzz_chat_seen.sql`, `99_alerts_seen.sql`. Undo: put the previous site version back; the functions may stay.
